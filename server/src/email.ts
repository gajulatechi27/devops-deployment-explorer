import type { SupabaseClient } from "@supabase/supabase-js";

type PaymentEmailInput = {
  paymentId: string;
  orderId: string;
  userId: string;
  amountMinor: number;
  currency: string;
  accessType: "lifetime" | "12_month";
  expiresAt: string | null;
};

type OutboxEmail = {
  id: string;
  notification_type: "customer_receipt" | "owner_payment";
  recipient: string;
  subject: string;
  html: string;
  text: string;
  attempts: number;
};

const from = process.env.EMAIL_FROM || "DeployLab <receipts@notify.deploylab.live>";
const replyTo = process.env.EMAIL_REPLY_TO || "support@deploylab.live";
const ownerEmail = process.env.OWNER_NOTIFICATION_EMAIL || "support@deploylab.live";

function money(amountMinor: number, currency: string) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(
    amountMinor / (currency === "JPY" ? 1 : 100)
  );
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]!);
}

export async function enqueuePaymentEmails(
  supabase: SupabaseClient,
  payment: PaymentEmailInput
) {
  const amount = money(payment.amountMinor, payment.currency);
  const accessLabel = payment.accessType === "lifetime" ? "Lifetime access" : "12-month access pass";
  const expiryLine = payment.expiresAt ? `<p><b>Access valid until:</b> ${escapeHtml(new Date(payment.expiresAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "long" }))}</p>` : "";
  const expiryText = payment.expiresAt ? ` Access valid until: ${new Date(payment.expiresAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "long" })}.` : "";
  const { data: authResult, error: authError } = await supabase.auth.admin.getUserById(payment.userId);
  if (authError) throw authError;
  const customerEmail = authResult.user?.email;
  const rows: Array<Record<string, unknown>> = [];

  if (customerEmail) {
    rows.push({
      payment_id: payment.paymentId,
      notification_type: "customer_receipt",
      recipient: customerEmail,
      subject: `Your DeployLab ${accessLabel.toLowerCase()} is confirmed`,
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#17202a"><h1 style="color:#0f766e">Welcome to DeployLab!</h1><p>Your payment was successful and your ${escapeHtml(accessLabel.toLowerCase())} is now active.</p><div style="padding:18px;background:#f3f7f6;border-radius:10px"><p><b>Product:</b> DeployLab All Access (${escapeHtml(accessLabel)})</p><p><b>Amount:</b> ${escapeHtml(amount)}</p>${expiryLine}<p><b>Payment ID:</b> ${escapeHtml(payment.paymentId)}</p><p><b>Order ID:</b> ${escapeHtml(payment.orderId)}</p></div><p>This is a one-time payment. There is no automatic renewal or future charge.</p><p>You can sign in at <a href="https://deploylab.live">deploylab.live</a> to start building.</p><p>Need help? Reply to this email or contact support@deploylab.live.</p><p>— DeployLab Team</p></div>`,
      text: `Welcome to DeployLab! Your ${accessLabel.toLowerCase()} is active.${expiryText} This is a one-time payment with no automatic renewal or future charge. Amount: ${amount}. Payment ID: ${payment.paymentId}. Order ID: ${payment.orderId}. Sign in at https://deploylab.live. Support: support@deploylab.live`
    });
  } else {
    console.warn("[email] Customer receipt not queued: Supabase user has no email", { userId: payment.userId, paymentId: payment.paymentId });
  }

  rows.push({
    payment_id: payment.paymentId,
    notification_type: "owner_payment",
    recipient: ownerEmail,
    subject: `DeployLab: payment received — ${amount}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#17202a"><h2>New DeployLab payment</h2><p>A ${escapeHtml(accessLabel.toLowerCase())} payment was captured.</p><p><b>Access type:</b> ${escapeHtml(accessLabel)}</p>${expiryLine}<p><b>Amount:</b> ${escapeHtml(amount)}</p><p><b>Customer:</b> ${escapeHtml(customerEmail || "Email unavailable")}</p><p><b>User ID:</b> ${escapeHtml(payment.userId)}</p><p><b>Payment ID:</b> ${escapeHtml(payment.paymentId)}</p><p><b>Order ID:</b> ${escapeHtml(payment.orderId)}</p></div>`,
    text: `New DeployLab payment. Access type: ${accessLabel}.${expiryText} Amount: ${amount}. Customer: ${customerEmail || "Email unavailable"}. User ID: ${payment.userId}. Payment ID: ${payment.paymentId}. Order ID: ${payment.orderId}.`
  });

  const { error } = await supabase.from("email_outbox").upsert(rows, {
    onConflict: "payment_id,notification_type",
    ignoreDuplicates: true
  });
  if (error) throw error;
}

async function sendWithResend(email: OutboxEmail) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("RESEND_API_KEY is not configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `deploylab-email-${email.id}`
    },
    body: JSON.stringify({
      from,
      to: [email.recipient],
      subject: email.subject,
      html: email.html,
      text: email.text,
      reply_to: replyTo
    })
  });
  const body = await response.json().catch(() => ({})) as { id?: string; message?: string };
  if (!response.ok) throw new Error(body.message || `Resend returned HTTP ${response.status}`);
  return body.id || null;
}

export async function processEmailOutbox(supabase: SupabaseClient, batchSize = 10) {
  const { data, error } = await supabase.rpc("claim_email_outbox", { batch_size: batchSize });
  if (error) throw error;
  const emails = (data || []) as OutboxEmail[];
  const results = { claimed: emails.length, sent: 0, failed: 0 };

  for (const email of emails) {
    try {
      const resendId = await sendWithResend(email);
      const { error: updateError } = await supabase.from("email_outbox").update({
        status: "sent",
        sent_at: new Date().toISOString(),
        provider_message_id: resendId,
        last_error: null,
        locked_at: null
      }).eq("id", email.id);
      if (updateError) throw updateError;
      results.sent++;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown email delivery error";
      const terminal = email.attempts >= 10;
      const { error: updateError } = await supabase.from("email_outbox").update({
        status: terminal ? "failed" : "pending",
        next_attempt_at: new Date(Date.now() + Math.min(2 ** email.attempts, 360) * 60_000).toISOString(),
        last_error: message.slice(0, 2000),
        locked_at: null
      }).eq("id", email.id);
      if (updateError) console.error("[email] Could not update failed outbox item", updateError);
      console.error("[email] Delivery failed", { outboxId: email.id, attempts: email.attempts, error: message });
      results.failed++;
    }
  }
  return results;
}
