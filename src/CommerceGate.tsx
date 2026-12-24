import { createContext, useContext, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { createClient, type Session } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const api = ((import.meta.env.VITE_API_URL as string | undefined) || "").replace(/\/$/, "");
const supabase = url && anon ? createClient(url, anon) : null;

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

type CommerceAccess = {
  hasFullAccess: boolean;
  userEmail: string;
  displayName: string;
  updateProfile: (name: string) => Promise<void>;
  setPassword: (password: string) => Promise<void>;
  upgrade: () => Promise<void>;
  signOut: () => Promise<void>;
  purchaseBusy: boolean;
  accountMessage: string;
};
const CommerceAccessContext = createContext<CommerceAccess>({
  hasFullAccess: false, userEmail: "", displayName: "", updateProfile: async () => {},
  upgrade: async () => {}, setPassword: async () => {}, signOut: async () => {}, purchaseBusy: false, accountMessage: "",
});
export function useCommerceAccess() { return useContext(CommerceAccessContext); }

function loadCheckout(): Promise<boolean> {
  return new Promise(resolve => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CommerceGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [hasFullAccess, setHasFullAccess] = useState(false);
  const [mode, setMode] = useState<"signup" | "login">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetMode, setResetMode] = useState<"request" | "update" | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirmPassword, setResetConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [purchaseBusy, setPurchaseBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [legalPage, setLegalPage] = useState<"about" | "terms" | "privacy" | null>(null);
  const [price, setPrice] = useState<{amount:number;currency:"INR"|"USD";symbol:string;label:string}>({amount:49900,currency:"INR",symbol:"₹",label:"₹499"});

  useEffect(() => {
    const country = (Intl.DateTimeFormat().resolvedOptions().locale.split("-")[1] || "").toUpperCase();
    if (country && country !== "IN") setPrice({amount:599,currency:"USD",symbol:"$",label:"$5.99"});
  }, []);

  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") setResetMode("update");
      setSession(nextSession);
      setHasFullAccess(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    if (!session || !api) { setHasFullAccess(false); return; }
    fetch(api + "/api/me/access", { headers: { Authorization: "Bearer " + session.access_token } })
      .then(async response => {
        if (!response.ok) throw new Error("Membership status is temporarily unavailable. Your free demo remains available.");
        return response.json();
      })
      .then(result => { if (active) setHasFullAccess(Boolean(result.hasAccess)); })
      .catch(error => { if (active) setMessage(error instanceof Error ? error.message : "Membership check unavailable."); });
    return () => { active = false; };
  }, [session]);

  async function authenticate(event: FormEvent) {
    event.preventDefault();
    if (!supabase) { setMessage("Authentication is not configured. Please try again later."); return; }
    if (mode === "signup" && password !== confirmPassword) { setMessage("Passwords do not match."); return; }
    setBusy(true); setMessage("");
    try {
      const result = mode === "signup"
        ? await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim(), name: name.trim() }, emailRedirectTo: window.location.origin } })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
      if (mode === "signup" && !result.data.session) {
        setMode("login");
        setMessage("Account created. Verify your email using the confirmation link, then sign in.");
      } else setMessage("Signed in successfully.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Authentication failed."); }
    finally { setBusy(false); }
  }

  async function signInWithProvider(provider: "google" | "apple") {
    if (!supabase) { setMessage("Authentication is not configured. Please try again later."); return; }
    setBusy(true); setMessage("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin, queryParams: { access_type: "offline", prompt: "select_account" } },
      });
      if (error) throw error;
    } catch (error) { setMessage(error instanceof Error ? error.message : `${provider === "google" ? "Google" : "Apple"} sign-in failed.`); setBusy(false); }
  }

  async function setAccountPassword(nextPassword: string) {
    if (!supabase) throw new Error("Authentication is not configured.");
    if (nextPassword.length < 8) throw new Error("Password must be at least 8 characters.");
    const { error } = await supabase.auth.updateUser({ password: nextPassword });
    if (error) throw error;
  }

  async function requestPasswordReset() {
    if (!supabase) throw new Error("Authentication is not configured.");
    if (!email.trim()) throw new Error("Enter your account email address first.");
    setBusy(true); setMessage("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
      if (error) throw error;
      setMessage("Password reset link sent. Check your email and open the link on this device.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not send password reset email."); }
    finally { setBusy(false); }
  }

  async function updateProfile(nextName: string) {
    if (!supabase) throw new Error("Authentication is not configured.");
    const cleanName = nextName.trim();
    if (!cleanName) throw new Error("Name cannot be empty.");
    const { error } = await supabase.auth.updateUser({ data: { full_name: cleanName, name: cleanName } });
    if (error) throw error;
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
  }

  async function upgrade() {
    if (!session) return;
    if (!api) { setMessage("Paid upgrades are not available until the DeployLab payment API is configured."); return; }
    setPurchaseBusy(true); setMessage("");
    try {
      const orderResponse = await fetch(api + "/api/payments/create-order", {
        method: "POST", headers: { Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ currency: price.currency }),
      });
      const order = await orderResponse.json();
      if (!orderResponse.ok) throw new Error(order.error || "Could not create payment order.");
      if (!(await loadCheckout()) || !window.Razorpay) throw new Error("Could not load Razorpay Checkout.");
      const checkout = new window.Razorpay({
        key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
        name: "DeployLab", description: "All deployment experiences — lifetime access",
        prefill: { email: session.user.email || "" },
        handler: async (payment: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            const verification = await fetch(api + "/api/payments/verify", {
              method: "POST", headers: { Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
              body: JSON.stringify(payment),
            });
            const result = await verification.json();
            if (!verification.ok || !result.hasAccess) throw new Error(result.error || "Payment verification is pending.");
            setHasFullAccess(true); setMessage("Payment verified. Lifetime access is now active on your account.");
          } catch (error) { setMessage(error instanceof Error ? error.message : "Payment verification failed. Contact support if money was deducted."); }
          finally { setPurchaseBusy(false); }
        },
        modal: { ondismiss: () => { setPurchaseBusy(false); setMessage("Checkout closed. No access was granted."); } },
      });
      checkout.open();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to start checkout."); setPurchaseBusy(false); }
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    setHasFullAccess(false); setMessage("");
  }

  if (!ready) return <div className="commerce-screen"><p>Loading DeployLab…</p></div>;
  if (!session && resetMode === "update") {
    async function submitNewPassword(event: FormEvent) {
      event.preventDefault();
      if (resetPassword.length < 8) { setMessage("Password must be at least 8 characters."); return; }
      if (resetPassword !== resetConfirmPassword) { setMessage("Passwords do not match."); return; }
      setBusy(true); setMessage("");
      try {
        const { error } = await supabase!.auth.updateUser({ password: resetPassword });
        if (error) throw error;
        await supabase!.auth.signOut();
        setResetMode(null); setResetPassword(""); setResetConfirmPassword("");
        setPassword(""); setMessage("Password updated. Sign in using your new password.");
      } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update password."); }
      finally { setBusy(false); }
    }
    return <main className="commerce-screen"><section className="commerce-auth">
      <div className="commerce-brand">DEPLOY<span>LAB</span></div>
      <h2>Create a new password</h2>
      <p>Choose a new password for your DeployLab account.</p>
      <form onSubmit={submitNewPassword}>
        <label>New password<input type="password" minLength={8} required autoComplete="new-password" value={resetPassword} onChange={event => setResetPassword(event.target.value)} /></label>
        <label>Confirm new password<input type="password" minLength={8} required autoComplete="new-password" value={resetConfirmPassword} onChange={event => setResetConfirmPassword(event.target.value)} /></label>
        <button className="commerce-primary" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
      </form>
      {message && <p className="commerce-message" role="status">{message}</p>}
    </section></main>;
  }

  if (!session) {
    return <main className="commerce-screen">
      <section className="commerce-hero">
        <div className="commerce-brand" style={{display:"block",position:"relative",visibility:"visible",opacity:1,color:"#edf4ff",fontSize:"clamp(38px,3vw,48px)",fontWeight:950,lineHeight:1.1,letterSpacing:".08em",margin:"0 0 34px",zIndex:2}}>DEPLOY<span style={{color:"#60a5fa"}}>LAB</span></div>
        <p className="commerce-eyebrow">DEPLOYMENT ENGINEERING, MADE INTERACTIVE</p>
        <h1>Build confidence in real-world deployment workflows.</h1>
        <p className="commerce-lead">Learn through interactive AWS, Azure, GCP, Kubernetes, Terraform, CI/CD, security and observability deployment simulations.</p>
        <ul className="commerce-list">
          <li>Create a free account and try one complete demo deployment</li>
          <li>Upgrade once to unlock all 49 deployment experiences</li>
          <li>Keep lifetime access on your account after payment</li>
          <li>Safe educational simulations — no cloud credentials required</li>
        </ul>
        <div className="commerce-price">{price.label} <small>one-time · lifetime access to all deployments</small></div>
      </section>
      <section className="commerce-auth">
        <h2>{mode === "signup" ? "Create your free account" : "Welcome back"}</h2>
        <p>{mode === "signup" ? "Start with one free demo deployment. No payment required." : "Sign in to continue to your DeployLab workspace."}</p>
        <form onSubmit={authenticate}>
          {mode === "signup" && <label>Full name<input type="text" autoComplete="name" required maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="Your full name" /></label>}
          <label>Email address<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" /></label>
          <label>Password<input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} required value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" /></label>
          {mode === "signup" && <label>Confirm password<input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder="Re-enter your password" /></label>}
          <button className="commerce-primary" disabled={busy || !supabase}>{busy ? "Please wait…" : mode === "signup" ? "Create free account" : "Sign in"}</button>
        </form>
        <div className="commerce-divider"><span>OR CONTINUE WITH</span></div>
        <button type="button" className="commerce-google" onClick={() => signInWithProvider("google")} disabled={busy || !supabase}><b>G</b> Continue with Google</button>
        <button type="button" className="commerce-google commerce-apple" onClick={() => signInWithProvider("apple")} disabled={busy || !supabase}><b className="apple-mark"></b> Continue with Apple</button>
        {mode === "login" && <button type="button" className="commerce-link" onClick={() => void requestPasswordReset()} disabled={busy}>Forgot password?</button>}
        <button type="button" className="commerce-link" onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setMessage(""); setPassword(""); setConfirmPassword(""); }}>
          {mode === "signup" ? "Already have an account? Sign in" : "New to DeployLab? Create a free account"}
        </button>
        {message && <p className="commerce-message" role="status">{message}</p>}
        {!supabase && <p className="commerce-message" role="status">Authentication is not configured. Please contact DeployLab support.</p>}
        <small className="commerce-legal">Paid access is activated only after the server verifies your payment. Your account retains its access when you sign in on another device.</small>
        <footer className="commerce-footer" aria-label="Company information">
          <button type="button" onClick={() => setLegalPage("about")}>About DeployLab</button>
          <button type="button" onClick={() => setLegalPage("terms")}>Terms &amp; Conditions</button>
          <button type="button" onClick={() => setLegalPage("privacy")}>Privacy Policy</button>
        </footer>
      </section>
      {legalPage && <div className="commerce-dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setLegalPage(null); }}>
        <section className="commerce-dialog" role="dialog" aria-modal="true" aria-labelledby="commerce-dialog-title">
          <button className="commerce-dialog-close" type="button" onClick={() => setLegalPage(null)} aria-label="Close">×</button>
          <h2 id="commerce-dialog-title">{legalPage === "about" ? "About DeployLab" : legalPage === "terms" ? "Terms & Conditions" : "Privacy Policy"}</h2>
          {legalPage === "about" ? <>
            <p>DeployLab is an interactive learning environment for deployment engineering. Explore guided simulations covering cloud infrastructure, Kubernetes, CI/CD, Terraform, security and observability.</p>
            <p>All workflows are educational simulations. DeployLab does not connect to or create resources in your cloud accounts.</p>
          </> : legalPage === "terms" ? <>
            <p><b>Use of the service.</b> DeployLab provides educational deployment simulations and learning materials. You are responsible for keeping your account credentials secure and for using the service lawfully.</p>
            <p><b>Free and paid access.</b> A free account includes the demo experience described on the website. The one-time purchase at the price displayed at checkout is intended to unlock lifetime access to the available deployment experiences for the purchasing account, subject to the service remaining available.</p>
            <p><b>Payments.</b> Payments are processed by Razorpay. Access is activated only after server-side payment verification. Do not share payment credentials or passwords with anyone claiming to represent DeployLab.</p>
            <p><b>Availability and changes.</b> We may improve, update or retire learning content and features. We do not guarantee uninterrupted availability or that simulated commands will behave exactly like a live cloud environment.</p>
            <p><b>Contact.</b> For account or payment questions, use the support contact published on DeployLab.</p>
            <p className="commerce-legal-draft">Starter terms draft: add the legal operator's name, support contact, governing law and a reviewed refund/cancellation policy before public paid launch.</p>
          </> : <>
            <p>DeployLab uses your email address and account details to create and secure your account, provide sign-in, remember your access entitlement and respond to support requests.</p>
            <p>Payments are handled by Razorpay. DeployLab does not store your full card, UPI PIN or banking credentials. Payment status and transaction references are processed by our server to verify access.</p>
            <p>We use Supabase for authentication and account data and may process technical information needed to operate and protect the service. We do not ask you to provide cloud-provider credentials for the educational simulations.</p>
            <p>Contact DeployLab support for privacy requests or questions. A final policy should identify the legal operator, contact address, retention periods and applicable privacy rights before public paid launch.</p>
          </>}
        </section>
      </div>}
    </main>;
  }

  const displayName = String(session.user.user_metadata?.full_name || session.user.user_metadata?.name || "");
  return <CommerceAccessContext.Provider value={{
    hasFullAccess, userEmail: session.user.email || "", displayName, updateProfile, setPassword: setAccountPassword, upgrade, signOut, purchaseBusy, accountMessage: message,
  }}>{children}</CommerceAccessContext.Provider>;
}
