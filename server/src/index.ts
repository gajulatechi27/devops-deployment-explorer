import "dotenv/config";
import crypto from "node:crypto";
import cors from "cors";
import express, { type Request, type Response, type NextFunction } from "express";
import Razorpay from "razorpay";
import { createClient, type User } from "@supabase/supabase-js";
import { z } from "zod";
import { enqueuePaymentEmails, processEmailOutbox } from "./email.js";

const required = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"] as const;
for (const key of required) if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);

const app = express();
const port = Number(process.env.PORT || 4242);
const inrAmount = Number(process.env.PRODUCT_AMOUNT_PAISE || 49900);
const usdAmount = Number(process.env.PRODUCT_AMOUNT_USD_CENTS || 599);
const lifetimeCutoff = Date.parse(process.env.ACCESS_LIFETIME_CUTOFF || "2027-01-01T06:30:00.000Z"); // 12:00 PM IST; override only in staging for QA

function addUtcMonthsClamped(value: Date, months: number) {
  const result = new Date(value);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}
const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { autoRefreshToken: false, persistSession: false }
});
const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID!, key_secret: process.env.RAZORPAY_KEY_SECRET! });

type AuthenticatedRequest = Request & { user?: User };
const asyncRoute = (fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => Promise.resolve(fn(req as AuthenticatedRequest, res, next)).catch(next);

app.use(cors({ origin: frontendUrl.split(",").map(v => v.trim()), credentials: false }));
app.use("/api/webhooks/razorpay", express.raw({ type: "application/json" }));
app.use(express.json({ limit: "100kb" }));

const requireUser = asyncRoute(async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: "Authentication required" });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return res.status(401).json({ error: "Invalid or expired session" });
  req.user = data.user;
  next();
});

app.get("/health", (_req, res) => res.json({ status: "ok", service: "deploylab-api" }));

app.get("/api/me/access", requireUser, asyncRoute(async (req, res) => {
  const { data, error } = await supabase.from("entitlements")
    .select("status, access_type, granted_at, expires_at")
    .eq("user_id", req.user!.id)
    .eq("product_key", "deploylab_all")
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  const hasAccess = Boolean(data && (data.access_type === "lifetime" || (data.expires_at && Date.parse(data.expires_at) > Date.now())));
  res.json({ hasAccess, entitlement: data ?? null, accessType: data?.access_type ?? null, expiresAt: data?.expires_at ?? null });
}));

app.post("/api/payments/create-order", requireUser, asyncRoute(async (req, res) => {
  const input = z.object({ currency: z.enum(["INR", "USD"]).default("INR") }).safeParse(req.body ?? {});
  if (!input.success) return res.status(400).json({ error: "Invalid request" });

  const { data: existing, error: entitlementError } = await supabase.from("entitlements")
    .select("id,access_type,expires_at").eq("user_id", req.user!.id).eq("product_key", "deploylab_all").eq("status", "active").maybeSingle();
  if (entitlementError) throw entitlementError;
  if (existing && (existing.access_type === "lifetime" || (existing.expires_at && Date.parse(existing.expires_at) > Date.now()))) return res.status(409).json({ error: "Paid access is already active on this account" });

  const currency = input.data.currency;
  const amount = currency === "USD" ? usdAmount : inrAmount;
  const receipt = `dl_${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
  const order = await razorpay.orders.create({ amount, currency, receipt, notes: { user_id: req.user!.id, product_key: "deploylab_all" } });
  const accessType = Date.now() < lifetimeCutoff ? "lifetime" : "12_month";
  const { error } = await supabase.from("payment_orders").insert({
    user_id: req.user!.id, razorpay_order_id: order.id, amount_paise: amount, currency, access_type: accessType,
    status: "created", product_key: "deploylab_all"
  });
  if (error) throw error;
  res.status(201).json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: process.env.RAZORPAY_KEY_ID, accessType });
}));

const verifySchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1)
});

async function grantPaidAccess(paymentId: string, orderId: string, userId: string) {
  const { data: order, error: orderError } = await supabase.from("payment_orders")
    .select("id,user_id,status,product_key,amount_paise,currency,access_type,created_at,expires_at")
    .eq("razorpay_order_id", orderId).maybeSingle();
  if (orderError) throw orderError;
  if (!order || order.user_id !== userId || order.product_key !== "deploylab_all" ||
      !["INR", "USD"].includes(order.currency)) throw new Error("Order does not match this account or product");
  const expectedAmount = order.currency === "USD" ? usdAmount : inrAmount;
  const payment = await razorpay.payments.fetch(paymentId);
  if (payment.order_id !== orderId || payment.status !== "captured" || Number(payment.amount) !== expectedAmount || payment.currency !== order.currency || Number(order.amount_paise) !== expectedAmount) {
    throw new Error("Payment is not captured for the expected order and amount");
  }

  const accessType = order.access_type === "12_month" ? "12_month" : "lifetime";
  const expiresAt = accessType === "12_month" ? (order.expires_at || addUtcMonthsClamped(new Date(), 12).toISOString()) : null;

  const { error: paymentError } = await supabase.from("payment_records").upsert({
    razorpay_payment_id: paymentId, razorpay_order_id: orderId, user_id: userId,
    amount_paise: Number(order.amount_paise), currency: order.currency, status: "captured"
  }, { onConflict: "razorpay_payment_id" });
  if (paymentError) throw paymentError;

  if (accessType === "12_month" && !order.expires_at) {
    const { error: expiryError } = await supabase.from("payment_orders").update({ expires_at: expiresAt }).eq("razorpay_order_id", orderId);
    if (expiryError) throw expiryError;
  }

  const { data: currentEntitlement, error: currentEntitlementError } = await supabase.from("entitlements")
    .select("access_type,status,expires_at").eq("user_id", userId).eq("product_key", "deploylab_all").maybeSingle();
  if (currentEntitlementError) throw currentEntitlementError;
  // Never replace an existing lifetime grant with a time-limited purchase.
  if (currentEntitlement?.access_type !== "lifetime") {
    const { error: entitlementError } = await supabase.from("entitlements").upsert({
      user_id: userId, product_key: "deploylab_all", access_type: accessType, status: "active",
      expires_at: expiresAt, source_payment_id: paymentId, granted_at: order.created_at
    }, { onConflict: "user_id,product_key" });
    if (entitlementError) throw entitlementError;
  }

  const { error: updateError } = await supabase.from("payment_orders")
    .update({ status: "paid", razorpay_payment_id: paymentId }).eq("razorpay_order_id", orderId);
  if (updateError) throw updateError;

  // Email is queued after access is granted. Email-provider failures never roll back
  // a captured payment or prevent the customer from receiving their purchased access.
  try {
    await enqueuePaymentEmails(supabase, {
      paymentId,
      orderId,
      userId,
      amountMinor: Number(order.amount_paise),
      currency: order.currency,
      accessType,
      expiresAt
    });
    void processEmailOutbox(supabase).catch(error => {
      console.error("[email] Background outbox processing failed", error);
    });
  } catch (error) {
    // A later payment verification/webhook retry can safely enqueue the same unique rows.
    console.error("[email] Could not enqueue payment notifications", { paymentId, error });
  }
  return { accessType, expiresAt };
}

app.post("/api/payments/verify", requireUser, asyncRoute(async (req, res) => {
  const parsed = verifySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Missing payment verification fields" });
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = parsed.data;
  const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(400).json({ error: "Payment signature verification failed" });

  const granted = await grantPaidAccess(paymentId, orderId, req.user!.id);
  res.json({ verified: true, hasAccess: true, accessType: granted.accessType, expiresAt: granted.expiresAt });
}));

app.post("/api/internal/email-outbox/process", asyncRoute(async (req, res) => {
  const configuredSecret = process.env.EMAIL_WORKER_SECRET || "";
  const suppliedSecret = req.header("authorization")?.replace(/^Bearer\s+/i, "") || "";
  const expected = Buffer.from(configuredSecret);
  const actual = Buffer.from(suppliedSecret);
  if (!configuredSecret || expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const result = await processEmailOutbox(supabase, 25);
  res.json({ ok: true, ...result });
}));

app.post("/api/webhooks/razorpay", asyncRoute(async (req, res) => {
  const signature = req.header("x-razorpay-signature") || "";
  const body = req.body as Buffer;
  const expected = crypto.createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!).update(body).digest("hex");
  const a = Buffer.from(expected); const b = Buffer.from(signature);
  if (!signature || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(400).send("Invalid webhook signature");

  const event = JSON.parse(body.toString("utf8")) as { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } } };
  const entity = event.payload?.payment?.entity;
  const eventId = req.header("x-razorpay-event-id") || crypto.createHash("sha256").update(body).digest("hex");
  // Process the event before recording its ID. If processing fails, Razorpay can retry
  // and the retry will not be incorrectly discarded as an already-completed event.
  if (event.event === "payment.captured" && entity?.id && entity.order_id) {
    const { data: order, error } = await supabase.from("payment_orders").select("user_id")
      .eq("razorpay_order_id", entity.order_id).maybeSingle();
    if (error) throw error;
    if (order?.user_id) await grantPaidAccess(entity.id, entity.order_id, order.user_id);
  }

  const { error: eventError } = await supabase.from("webhook_events").insert({ event_id: eventId, event_type: event.event || "unknown" });
  if (eventError?.code === "23505") return res.status(200).json({ received: true, duplicate: true });
  if (eventError) throw eventError;
  res.status(200).json({ received: true });
}));

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[api-error]", err);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

app.listen(port, () => console.log(`DeployLab API listening on :${port}`));
