import React, { createContext, useContext, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { createClient, type Session } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const api = ((import.meta.env.VITE_API_URL as string | undefined) || "").replace(/\/$/, "");
const supabase = url && anon ? createClient(url, anon) : null;
const LIFETIME_CUTOFF = Date.parse((import.meta.env.VITE_ACCESS_LIFETIME_CUTOFF as string | undefined) || "2027-01-01T06:30:00.000Z"); // staging may override for offer-path QA

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

type CommerceAccess = {
  hasFullAccess: boolean;
  accessType: "lifetime" | "12_month" | null;
  expiresAt: string | null;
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
  hasFullAccess: false, accessType: null, expiresAt: null, userEmail: "", displayName: "", updateProfile: async () => {},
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

const deploymentCards = [
  {
    category: "AWS · KUBERNETES",
    title: "GitHub Actions → Amazon EKS",
    nodes: [["GitHub","Source"],["Actions","Build & test"],["Amazon ECR","Image registry"],["Amazon EKS","Rollout"]],
    command: "$ kubectl apply -f deployment.yaml",
    result: "deployment.apps/web configured",
    verify: "$ kubectl rollout status deploy/web",
    success: "deployment successfully rolled out",
  },
  {
    category: "AWS · TERRAFORM",
    title: "Terraform → AWS VPC",
    nodes: [["Git","Configuration"],["Terraform","Plan"],["AWS VPC","Networking"],["Subnets","Provisioned"]],
    command: "$ terraform init",
    result: "Terraform providers initialized",
    verify: "$ terraform apply",
    success: "Infrastructure plan applied successfully",
  },
  {
    category: "AZURE · CONTAINERS",
    title: "Azure Pipelines → AKS",
    nodes: [["Azure Repos","Source"],["Pipelines","Build & test"],["ACR","Image registry"],["AKS","Deployment"]],
    command: "$ az aks get-credentials --name demo",
    result: "Kubernetes context configured",
    verify: "$ kubectl rollout status deploy/api",
    success: "deployment successfully rolled out",
  },
  {
    category: "GCP · KUBERNETES",
    title: "Cloud Build → Google GKE",
    nodes: [["Cloud Source","Repository"],["Cloud Build","Build"],["Artifact Reg.","Image"],["Google GKE","Rollout"]],
    command: "$ gcloud container clusters get-credentials demo",
    result: "GKE cluster credentials configured",
    verify: "$ kubectl get deployments",
    success: "all simulated workloads available",
  },
];

const heroHeadlines = [
  "Practise 33 deployment workflows in your browser. No cloud account. No cloud bill.",
  "Build practical AWS, Azure and Google Cloud deployment skills.",
  "Learn Kubernetes, Terraform and CI/CD through guided simulations.",
  "Explore infrastructure, security and observability — hands-on.",
  "Practise deployment failures, inspect logs and sharpen recovery skills.",
  "Turn DevOps concepts into practical experience, one interactive lab at a time.",
];

export default function CommerceGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [hasFullAccess, setHasFullAccess] = useState(false);
  const [accessType, setAccessType] = useState<"lifetime" | "12_month" | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [offerAccessType, setOfferAccessType] = useState<"lifetime" | "12_month">(Date.now() < LIFETIME_CUTOFF ? "lifetime" : "12_month");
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
  const [legalPage, setLegalPage] = useState<"about" | "terms" | "privacy" | "refund" | null>(null);
  const [guestDemo, setGuestDemo] = useState(false);
  const [heroHeadlineIndex, setHeroHeadlineIndex] = useState(0);
  const [activeDeploymentCard, setActiveDeploymentCard] = useState(0);
  const [deploymentStackHovered, setDeploymentStackHovered] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [price, setPrice] = useState<{amount:number;currency:"INR"|"USD";symbol:string;label:string}>({amount:49900,currency:"INR",symbol:"₹",label:"₹499"});

  useEffect(() => {
    const interval = window.setInterval(() => {
      setHeroHeadlineIndex(current => (current + 1) % heroHeadlines.length);
    }, 5000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!deploymentStackHovered) return;
    const interval = window.setInterval(() => {
      setActiveDeploymentCard(current => (current + 1) % deploymentCards.length);
    }, 1700);
    return () => window.clearInterval(interval);
  }, [deploymentStackHovered]);

  // DeployLab currently displays and charges one fixed India price to all visitors.
  // Keep the checkout currency aligned with the displayed ₹499 price.
  useEffect(() => {
    setPrice({amount:49900,currency:"INR",symbol:"₹",label:"₹499"});
  }, []);

  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") setResetMode("update");
      setSession(nextSession);
      setHasFullAccess(false); setAccessType(null); setExpiresAt(null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    if (!session || !api) { setHasFullAccess(false); setAccessType(null); setExpiresAt(null); return; }
    fetch(api + "/api/me/access", { headers: { Authorization: "Bearer " + session.access_token } })
      .then(async response => {
        if (!response.ok) throw new Error("Membership status is temporarily unavailable. Your free demo remains available.");
        return response.json();
      })
      .then(result => { if (active) { setHasFullAccess(Boolean(result.hasAccess)); setAccessType(result.accessType || result.entitlement?.access_type || null); setExpiresAt(result.expiresAt || result.entitlement?.expires_at || null); } })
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

  async function signInWithProvider(provider: "google") {
    if (!supabase) { setMessage("Authentication is not configured. Please try again later."); return; }
    setBusy(true); setMessage("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin, queryParams: { access_type: "offline", prompt: "select_account" } },
      });
      if (error) throw error;
    } catch (error) { setMessage(error instanceof Error ? error.message : "Google sign-in failed."); setBusy(false); }
  }

  async function setAccountPassword(nextPassword: string) {
    if (!supabase) throw new Error("Authentication is not configured.");
    if (nextPassword.length < 8) throw new Error("Password must be at least 8 characters.");
    const { error } = await supabase.auth.updateUser({ password: nextPassword });
    if (error) throw error;
  }

  async function requestPasswordReset() {
    if (!supabase) { setMessage("Password recovery is temporarily unavailable. Please contact support."); return; }
    const cleanEmail = email.trim();
    if (!cleanEmail) { setMessage("Enter your account email address first."); return; }
    setBusy(true); setMessage("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo: window.location.origin });
      if (error) throw error;
      setMessage("If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.");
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
      setOfferAccessType(order.accessType === "lifetime" ? "lifetime" : "12_month");
      if (!(await loadCheckout()) || !window.Razorpay) throw new Error("Could not load Razorpay Checkout.");
      const checkout = new window.Razorpay({
        key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
        name: "DeployLab", description: order.accessType === "lifetime" ? "All deployment experiences — lifetime access" : "All deployment experiences — 12-month access pass", 
        prefill: { email: session.user.email || "" },
        handler: async (payment: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            const verification = await fetch(api + "/api/payments/verify", {
              method: "POST", headers: { Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
              body: JSON.stringify(payment),
            });
            const result = await verification.json();
            if (!verification.ok || !result.hasAccess) throw new Error(result.error || "Payment verification is pending.");
            setHasFullAccess(true); setAccessType(result.accessType || order.accessType); setExpiresAt(result.expiresAt || null); setMessage(result.accessType === "lifetime" ? "Payment verified. Lifetime access is now active on your account." : "Payment verified. Your 12-month access pass is now active. It will expire automatically; there is no automatic renewal or future charge.");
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
    setHasFullAccess(false); setAccessType(null); setExpiresAt(null); setMessage("");
  }

  if (!ready) return <div className="commerce-screen"><p>Loading DeployLab…</p></div>;
  if (resetMode === "update") {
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
    return <main className="commerce-screen"><section className="commerce-auth" id="commerce-auth-panel">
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

  if (!session && guestDemo) {
    return <CommerceAccessContext.Provider value={{hasFullAccess:false,accessType:null,expiresAt:null,userEmail:"",displayName:"",updateProfile:async()=>{},setPassword:setAccountPassword,upgrade:async()=>{setMessage("Create a free account to purchase and keep paid access.");},signOut:async()=>{setGuestDemo(false);},purchaseBusy:false,accountMessage:""}}>{children}</CommerceAccessContext.Provider>;
  }

  if (!session) {
    return <main className="commerce-screen">
      <header className="commerce-topnav" aria-label="DeployLab header">
        <div className="commerce-brand-lockup"><img className="commerce-topnav-logo" src="/deploylab-logo.svg" alt="DeployLab" width="280" height="62" /><span>DEPLOYMENT ENGINEERING, MADE INTERACTIVE</span></div>
        <button type="button" className="commerce-signin-cta" onClick={() => setAuthOpen(true)} aria-label="Sign in to DeployLab">Sign in</button>
      </header>
      <section className="commerce-hero">
        <p className="commerce-eyebrow">DEPLOYMENT ENGINEERING, MADE INTERACTIVE</p>
        <h1 key={heroHeadlineIndex} className="commerce-rotating-headline">{heroHeadlines[heroHeadlineIndex]}</h1>
        <p className="commerce-lead">Explore guided labs for AWS, Azure, Google Cloud, Kubernetes, Terraform, CI/CD, security and observability.</p>
        <button type="button" className="commerce-try-button" onClick={() => setGuestDemo(true)}>Try a free deployment <span aria-hidden="true">→</span></button>
        <p className="commerce-demo-note">Start instantly — no sign-up, cloud account or credentials required.</p>
        <ul className="commerce-list">
          <li>One complete guided demo, free</li>
          <li>33 deployment workflows + 6 reference architectures</li>
          <li>{offerAccessType === "lifetime" ? "Lifetime access for launch orders before 1 Jan 2027, 12:00 PM IST" : "12 months of access from activation; expires automatically"}</li>
          <li>Simulated labs — no cloud resources or credentials</li>
        </ul>
        <div className="commerce-price">{price.label} <small>{offerAccessType === "lifetime" ? "Launch offer: lifetime access · all 33 workflows + 6 architectures" : "One-time payment · 12-month access · no auto-renewal"}</small></div>
        <div className="commerce-trust"><b>Designed & built by Gajula Pavan Kumar</b><span>Support email: support@deploylab.live</span><span>Secure checkout · Refunds handled under our published policy and applicable consumer law.</span></div>
      </section>
      <div
        className="commerce-deployment-stack"
        aria-label="Four interactive deployment workflow previews"
        onMouseEnter={() => setDeploymentStackHovered(true)}
        onMouseLeave={() => setDeploymentStackHovered(false)}
        onFocus={() => setDeploymentStackHovered(true)}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDeploymentStackHovered(false); }}
      >
        {deploymentCards.map((card,index) => {
          const position = (index - activeDeploymentCard + deploymentCards.length) % deploymentCards.length;
          return (
            <section
              key={card.title}
              className={`commerce-preview commerce-stack-card commerce-stack-position-${position}`}
              aria-label={card.title + " simulated deployment preview"}
              aria-hidden={position !== 0}
            >
              <div className="commerce-preview-top"><span className="commerce-preview-dot"></span><span>DEPLOYLAB · SIMULATION PREVIEW</span><span className="commerce-preview-live">DEMO</span></div>
              <div className="commerce-preview-heading"><div><small>{card.category}</small><h2>{card.title}</h2></div><span className="commerce-preview-status">● Simulated</span></div>
              <div className="commerce-preview-flow">
                {card.nodes.map((node,nodeIndex) => (
                  <React.Fragment key={node[0]}>
                    <div className="commerce-preview-node"><b>{String(nodeIndex+1).padStart(2,"0")}</b><strong>{node[0]}</strong><small>{node[1]}</small></div>
                    {nodeIndex < card.nodes.length-1 && <span className="commerce-preview-arrow">→</span>}
                  </React.Fragment>
                ))}
              </div>
              <div className="commerce-preview-terminal"><div><i></i><i></i><i></i><span>SIMULATED TERMINAL</span></div><code>{card.command}</code><code className="commerce-preview-ok">{card.result}</code><code>{card.verify}</code><code className="commerce-preview-ok">{card.success}</code></div>
              <p className="commerce-preview-caption">Illustrative guided lab. Explore deployment steps, inspect simulated output and practise recovery decisions. No real cloud resources are created.</p>
            </section>
          );
        })}
        <div className="commerce-stack-hint" aria-hidden="true"><span>4 DEPLOYMENT PREVIEWS</span><span>Move pointer to explore →</span></div>
      </div>
      {authOpen && <div className="commerce-auth-backdrop" aria-hidden="true" onMouseDown={() => setAuthOpen(false)} />}
      {authOpen && <section className="commerce-auth" id="commerce-auth-panel" role="dialog" aria-modal="true" aria-labelledby="commerce-auth-title">
        <button type="button" className="commerce-dialog-close" onClick={() => setAuthOpen(false)} aria-label="Close sign-in">×</button>
        <img className="commerce-auth-logo" src="/deploylab-logo.svg" alt="DeployLab" width="180" height="40" />
        <h2 id="commerce-auth-title">{mode === "signup" ? "Create your free account" : "Sign in"}</h2>
        <p>{mode === "signup" ? "Start with one free demo deployment. No payment required." : "Sign in to continue to your DeployLab workspace."}</p>
        <form onSubmit={authenticate}>
          {mode === "signup" && <label>Full name<input type="text" autoComplete="name" required maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="Your full name" /></label>}
          <label>Email address<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" /></label>
          <label>Password<div className="commerce-password-field"><input type={showPassword ? "text" : "password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={mode === "signup" ? 8 : undefined} required value={password} onChange={event => setPassword(event.target.value)} placeholder={mode === "signup" ? "At least 8 characters" : "Enter your password"} /><button type="button" className="commerce-password-toggle" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button></div></label>
          {mode === "signup" && <label>Confirm password<input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder="Re-enter your password" /></label>}
          <button className="commerce-primary" disabled={busy || !supabase}>{busy ? "Please wait…" : mode === "signup" ? "Create free account" : "Sign in"}</button>
        </form>
        <div className="commerce-divider"><span>OR CONTINUE WITH</span></div>
        <button type="button" className="commerce-google" onClick={() => signInWithProvider("google")} disabled={busy || !supabase}><b className="commerce-google-mark" aria-hidden="true">G</b> Continue with Google</button>
        {mode === "login" && <button type="button" className="commerce-link commerce-forgot-link" onClick={() => void requestPasswordReset()} disabled={busy}>Forgot password?</button>}
        <button type="button" className="commerce-link" onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setMessage(""); setPassword(""); setConfirmPassword(""); }}>
          {mode === "signup" ? <><span>Already have an account?</span> <strong>Sign in</strong> <span className="commerce-auth-switch-arrow">→</span></> : <><span>New to DeployLab?</span> <strong>Create a free account</strong> <span className="commerce-auth-switch-arrow">→</span></>}
        </button>
        <p className="commerce-auth-terms">{mode === "signup" ? "By creating an account, you agree to our " : "Please review our "}<button type="button" onClick={() => { setAuthOpen(false); setLegalPage("terms"); }}>Terms &amp; Conditions</button> and <button type="button" onClick={() => { setAuthOpen(false); setLegalPage("privacy"); }}>Privacy Policy</button>.</p>
        {message && <p className="commerce-message" role="status">{message}</p>}
        {!supabase && <p className="commerce-message" role="status">Authentication is not configured. Please contact DeployLab support.</p>}
        <small className="commerce-legal"></small>
      </section>}
      <footer className="commerce-footer" aria-label="Company information">
        <button type="button" onClick={() => setLegalPage("about")}>About DeployLab</button>
        <button type="button" onClick={() => setLegalPage("terms")}>Terms &amp; Conditions</button>
        <button type="button" onClick={() => setLegalPage("privacy")}>Privacy Policy</button>
        <button type="button" onClick={() => setLegalPage("refund")}>Refund Policy</button>
        <small className="commerce-copyright">© 2027 DeployLab. All rights reserved.</small>
      </footer>
      {legalPage && <div className="commerce-dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setLegalPage(null); }}>
        <section className="commerce-dialog" role="dialog" aria-modal="true" aria-labelledby="commerce-dialog-title">
          <button className="commerce-dialog-close" type="button" onClick={() => setLegalPage(null)} aria-label="Close">×</button>
          <h2 id="commerce-dialog-title">{legalPage === "about" ? "About DeployLab" : legalPage === "terms" ? "Terms & Conditions" : legalPage === "privacy" ? "Privacy Policy" : "Refund Policy"}</h2>
          {legalPage === "about" ? <>
            <p><b>DeployLab</b> is a browser-based deployment engineering and DevOps learning platform independently designed and developed by Gajula Pavan Kumar. It helps learners understand how software moves from source code to a running service through guided, interactive and repeatable simulations.</p>
            <h3>What you can learn</h3>
            <p><b>Catalogue:</b> 33 deployment workflows and 6 reference architectures are included in the paid catalogue. Workflows cover AWS, Microsoft Azure, Google Cloud and on-premises deployments.</p>
            <p><b>How simulations work:</b> choose a workflow, inspect its architecture and follow guided deployment stages. Depending on the lab, you can run supported simulated terminal commands, inspect command output and logs, advance or replay steps, and practise troubleshooting or rollback decisions. These actions update simulated lab state only; they do not execute against your cloud account or local machine.</p>
            <ul>
              <li><b>AWS:</b> EKS, EC2, ECS Fargate, Lambda/SAM, S3/CloudFront, RDS/Flyway, Elastic Beanstalk, App Runner, Step Functions, Glue ETL and CloudFormation.</li>
              <li><b>Azure:</b> AKS, Azure Functions, App Service, Container Apps, Linux VM, Azure SQL/Flyway, Static Web Apps, AKS/Helm, Data Factory and Bicep.</li>
              <li><b>Google Cloud:</b> GKE, Cloud Run, Cloud Functions, App Engine, Compute Engine, Cloud SQL/Flyway, Cloud Storage/CDN, GKE/Helm, Dataflow and Terraform.</li>
              <li><b>On-premises/cross-platform:</b> GitLab CI to Docker on Linux and a marketplace reference deployment workflow.</li>
            </ul>
            <p><b>Reference architectures:</b> retail, streaming, food delivery, digital banking, real-time payments and multi-tenant SaaS.</p>
            <ul>
              <li><b>Deployment architectures:</b> Explore cloud and on-premises reference designs, application components, infrastructure relationships and deployment flows.</li>
              <li><b>Deployment simulator:</b> Follow staged CI/CD and release workflows, inspect commands and logs, observe simulated success or failure, and practise retry and rollback decisions.</li>
              <li><b>Terminal and command practice:</b> Try supported simulated Git, Docker and Kubernetes commands and learn how command output changes application state.</li>
              <li><b>Infrastructure as Code:</b> Inspect Terraform examples, configuration files and simulated plan/apply concepts.</li>
              <li><b>Kubernetes:</b> Review workload manifests and practise deployments, services, pods and related operational tasks in a simulated cluster.</li>
              <li><b>Deployment files:</b> Browse architecture-specific example files such as YAML manifests, Dockerfiles, pipeline definitions and Terraform configuration, and download available reference files for offline study.</li>
              <li><b>Operations:</b> Study security guidance, cost estimates, runbooks, synthetic observability data and architecture-aware troubleshooting scenarios.</li>
              <li><b>Learning paths:</b> Work through lessons and knowledge checks connected to deployment scenarios.</li>
            </ul>
            <h3>How to get started</h3>
            <ol>
              <li>Try the free demo without signing up. Create an account when you want to buy access.</li>
              <li>Open the free demo deployment and select a workspace such as Architectures, Terminal, Terraform or Kubernetes.</li>
              <li>Inspect the overview, files, commands and guided steps before running the simulation.</li>
              <li>Advance the simulation, inspect generated logs, practise troubleshooting and use reset to repeat the exercise.</li>
              <li>Use the file browser to download available sample configuration files and study them locally.</li>
            </ol>
            <p><b>Important simulation boundary:</b> DeployLab is an educational simulator. It does not provision, modify or manage real AWS, Azure, GCP or on-premises infrastructure. Commands, costs, logs, metrics, alerts, security checks and deployment results are illustrative. Never enter real cloud credentials, API keys or production secrets.</p>
            <h3>Contact &amp; Grievance Officer</h3><p>Gajula Pavan Kumar, Proprietor/Operator and Grievance Officer<br/>Address: Hyderabad, Hitech City – Izzathnagar, Telangana, India<br/>Phone: 9618000948<br/>Email: support@deploylab.live<br/>We acknowledge complaints within 48 hours and resolve them within one month.</p>
          </> : legalPage === "refund" ? <>
            <p><b>Last updated: 26 December 2026</b></p>
            <p><b>After paid access is activated, purchases are non-refundable for change of mind, accidental purchase or non-use.</b> Please check the access term, account, product description and ₹499 price before checkout. The launch offer provides lifetime access for eligible orders created before 1 January 2027 at 12:00 PM IST. Orders created at or after that cutoff receive a 12-month access pass. Both are one-time ₹499 payments; the 12-month pass expires automatically and is not renewed or charged again.</p>
            <h3>Eligible payment issues</h3>
            <ul>
              <li><b>Duplicate charge:</b> report the duplicate transaction within 7 calendar days of the charge. Verified duplicate payments will be refunded to the original payment method, subject to payment-provider processing.</li>
              <li><b>Payment debited but access not activated:</b> contact support within 7 calendar days with the order/payment reference. We will activate access or refund the payment.</li>
              <li><b>Defective, deficient or materially misdescribed service:</b> contact support as soon as possible. Applicable statutory consumer rights and remedies are not restricted by the 7-day reporting period or this policy.</li>
            </ul>
            <p>Approved refunds are initiated within 10 working days.</p>
            <p>Contact &amp; Grievance Officer: Gajula Pavan Kumar, Proprietor/Operator and Grievance Officer. Address: Hyderabad, Hitech City – Izzathnagar, Telangana, India. Phone: 9618000948. Email: support@deploylab.live. We acknowledge complaints within 48 hours and resolve them within one month.</p>
            <p>Refunds required by applicable law will be provided as required. This policy does not limit mandatory consumer rights, chargeback rights or remedies available under applicable law. Contact support@deploylab.live and include only your order/payment reference; never share card details, UPI PINs or passwords.</p>
          </> : legalPage === "terms" ? <>
            <p><b>Last updated:</b> 26 December 2026</p>
            <p>These Terms &amp; Conditions govern access to DeployLab at deploylab.live. By creating an account, accessing or purchasing the service, you agree to these terms. If you do not agree, do not use the service.</p>
            <h3>1. Operator and contact</h3>
            <p>DeployLab is operated by Gajula Pavan Kumar, India. Contact &amp; Grievance Officer: Gajula Pavan Kumar, Proprietor/Operator and Grievance Officer. Address: Hyderabad, Hitech City – Izzathnagar, Telangana, India. Phone: 9618000948. Email: support@deploylab.live. We acknowledge complaints within 48 hours and resolve them within one month.</p>
            <h3>2. Service description and educational limitations</h3>
            <p>DeployLab provides browser-based educational content and simulations for deployment engineering, cloud architecture, CI/CD, Terraform, Kubernetes, terminal commands, security, cost estimation, runbooks and observability. Unless expressly stated otherwise, all infrastructure, commands, files, logs, metrics, costs, security results and deployment outcomes are examples or simulations. The service does not connect to or operate your cloud accounts, provision infrastructure, execute commands on your machines or provide production monitoring. You must independently validate any example before using it outside DeployLab.</p>
            <h3>3. Accounts and security</h3>
            <p>You must provide accurate account information, keep your password and sign-in methods secure, and promptly notify us of suspected unauthorised access. You are responsible for activity performed through your account, except to the extent applicable law provides otherwise. You must not share, resell, transfer or commercially exploit account access without our written permission.</p>
            <h3>4. Free and paid access</h3>
            <p>You can try the free demo without signing up. Create an account when you want to purchase paid access. The free demo scope is identified in the product interface. Paid access is a one-time purchase for the DeployLab account used at checkout. The launch offer is available from 28 December 2026 until 1 January 2027 at 12:00 PM India Standard Time (IST): orders created by our server before that cutoff receive lifetime access to the paid deployment experiences included in the product at the time of purchase. “Lifetime” means for as long as the relevant product/service is operated and made available by DeployLab; it is not a promise that every feature will remain unchanged or that the service will operate forever. Orders created at or after 1 January 2027, 12:00 PM IST receive a 12-month access pass for the same one-time ₹499 payment. The 12-month period begins when the payment is successfully verified and access is activated, and the pass expires automatically at the end of that period. It does not auto-renew, create a recurring mandate, or trigger any second-year or other future charge. No cancellation action is needed to stop future billing because there is no future billing. Access is personal to the purchasing account and is not transferable. Existing lifetime entitlements remain lifetime and will not be converted to a time-limited pass.</p>
            <h3>5. Pricing, payment processing and delivery</h3><p>Digital service only. Access is activated on your account after payment is verified; nothing is shipped. The one-time price is ₹499. The access term is determined by the server when the payment order is created and is shown before checkout: lifetime for orders created before 1 January 2027, 12:00 PM IST; otherwise a 12-month pass. If checkout remains open across the cutoff, the access term displayed on that order remains the applicable term for that order.</p>
            <p>The applicable price and currency are shown before checkout. Payments are processed by Razorpay and may be subject to its terms, payment methods, bank rules, taxes or currency conversion. DeployLab does not receive or store your full card number, UPI PIN or banking password. Paid access is activated only after payment is confirmed and verified. A payment initiation, screenshot or bank debit notification alone does not establish entitlement. If money is debited but access is not activated, contact support with the order/payment reference; do not share card details, UPI PINs or passwords.</p>
            <h3>6. Refunds and cancellations</h3>
            <p>There is no recurring subscription or automatic renewal. A 12-month access pass ends automatically when its 12-month term expires; no cancellation request is required and no further payment is taken. Paid access is non-refundable for change of mind, accidental purchase or non-use once activated. Report duplicate charges or payment debited without access within 7 calendar days of the transaction, with the order/payment reference. We will activate access or refund the payment. Approved refunds are initiated within 10 working days. Defective, deficient or materially misdescribed service issues should be reported promptly. Nothing in this policy limits statutory consumer rights, chargeback rights or remedies, or refunds required by applicable law. See the Refund Policy for details.</p>
            <h3>7. Acceptable use and intellectual property</h3>
            <p>You must not misuse the service, attempt unauthorised access, disrupt its operation, upload malware, scrape or redistribute protected content, misrepresent simulations as real production evidence, or use examples to violate law or third-party rights. DeployLab and its original content, branding and software are owned by or licensed to the operator. You may use learning examples for personal study; third-party tools, trademarks and open-source components remain subject to their respective licences.</p>
            <h3>8. Availability, updates and suspension</h3>
            <p>We may maintain, update, change or discontinue content and features to improve security, accuracy or operation. We will not intentionally misrepresent a simulated capability as a live integration. We may suspend access for suspected fraud, security threats, unlawful use or material breach, subject to applicable law and any rights you may have.</p>
            <h3>9. Disclaimers and limitation</h3>
            <p>The service is provided for educational purposes and, to the extent permitted by law, on an “as available” basis. We do not warrant that simulations are error-free, that sample configurations are suitable for production, or that the service will be uninterrupted. Nothing in these terms excludes liability that cannot be excluded under applicable law, including statutory consumer rights or liability for fraud or wilful misconduct.</p>
            <h3>10. Governing law and disputes</h3>
            <p>These terms are governed by the laws of India. Subject to mandatory consumer-protection rights and the jurisdiction of competent consumer authorities/courts, disputes will be subject to the competent courts in India.</p>
            <h3>11. Changes and contact</h3>
            <p>We may update these terms by publishing a revised version with a new “Last updated” date.</p>
            <p>Contact &amp; Grievance Officer: Gajula Pavan Kumar, Proprietor/Operator and Grievance Officer. Address: Hyderabad, Hitech City – Izzathnagar, Telangana, India. Phone: 9618000948. Email: support@deploylab.live. We acknowledge complaints within 48 hours and resolve them within one month.</p>
          </> : <>
            <p><b>Privacy Policy · Last updated: 26 December 2026</b></p>
            <p>This policy explains how Gajula Pavan Kumar, the individual operator of DeployLab (India), collects and uses personal data when you visit deploylab.live, create an account, use learning simulations or make a purchase.</p>
            <h3>1. Information we collect</h3>
            <ul>
              <li><b>Account information:</b> email address, name/profile details and authentication identifiers. If you use Google sign-in, Google provides account information permitted by the sign-in flow, such as your email address, name and profile image.</li>
              <li><b>Account and service records:</b> sign-in/session-related records, account preferences, access entitlements and support correspondence.</li>
              <li><b>Payment information:</b> order IDs, payment IDs, amount, currency, payment status and verification records. Payments are handled by Razorpay; we do not store full card numbers, UPI PINs or bank passwords.</li>
              <li><b>Technical and usage information:</b> device/browser information, IP/network information processed by hosting/security services, page and feature usage, diagnostic events and cookies or similar identifiers.</li>
              <li><b>Local learning state:</b> some simulation and quiz progress may be stored in your browser on your device. Clearing browser storage may remove that local progress.</li>
            </ul>
            <h3>2. Why we use information</h3>
            <p>We use information to create and authenticate accounts, maintain sessions, provide the free demo and paid entitlement, process and verify payments, operate and secure the service, diagnose errors, understand aggregate site usage, respond to support requests, prevent fraud and comply with legal obligations.</p>
            <h3>3. Service providers and sharing</h3>
            <ul>
              <li><b>Supabase:</b> authentication and account/commerce database infrastructure.</li>
              <li><b>Razorpay:</b> payment checkout and payment processing/verification.</li>
              <li><b>Google:</b> Google OAuth sign-in and Google Analytics measurement. Google may process data under its own policies and settings.</li>
              <li><b>Hosting and delivery providers:</b> website/API hosting, security, error handling and content delivery as required to operate DeployLab.</li>
            </ul>
            <p>We share only information reasonably needed by these providers to perform their services, to protect the service, or where required by law. We do not sell your personal information.</p>
            <h3>4. Cookies and analytics</h3>
            <p>DeployLab and its providers may use essential storage/cookies for authentication, security and preferences. Google Analytics may use identifiers to measure website usage. You can manage cookies through your browser; disabling essential cookies may affect sign-in or other functions. DeployLab does not currently use advertising cookies or display third-party ads.</p>
            <h3>5. Data retention</h3>
            <p>We retain account and transaction records while needed to provide the service, maintain access entitlements, resolve disputes, prevent fraud and meet legal/accounting obligations. Some payment and security records may need to be retained after account closure. Local learning data remains in your browser until you clear it or it is otherwise removed. We do not promise a fixed deletion period where legal, security or accounting requirements require longer retention.</p>
            <h3>6. Security</h3>
            <p>We use service providers and reasonable technical/organisational safeguards intended to protect information. No internet transmission or storage system can be guaranteed completely secure. Do not enter cloud credentials, private keys, production secrets or payment authentication details into DeployLab labs or support messages.</p>
            <h3>7. Your choices and requests</h3>
            <p>You may update profile information in your account, manage Google account permissions through Google, and request access, correction or deletion of personal information by contacting us. We may need to verify your identity before acting. Account deletion or data removal may be limited where records must be retained for legal, payment, security or dispute purposes. You may withdraw permissions for optional provider features through the relevant provider settings; this may affect those features.</p>
            <h3>8. Children</h3>
            <p>You must be 18 years or older to create a DeployLab account or purchase access. DeployLab is not intended for children.</p>
            <h3>9. International processing and changes</h3>
            <p>Our service providers may process information in locations outside your state or country, subject to their infrastructure and applicable law. We may update this policy from time to time and will publish the revised date on this page.</p>
            <h3>10. Privacy contact and grievance requests</h3>
            <p>For privacy questions, data requests or complaints, contact: Gajula Pavan Kumar, Proprietor/Operator and Grievance Officer. Address: Hyderabad, Hitech City – Izzathnagar, Telangana, India. Phone: 9618000948. Email: support@deploylab.live. We acknowledge complaints within 48 hours and resolve them within one month.</p>
          </>}
        </section>
      </div>}
    </main>;
  }

  const displayName = String(session.user.user_metadata?.full_name || session.user.user_metadata?.name || "");
  return <CommerceAccessContext.Provider value={{
    hasFullAccess, accessType, expiresAt, userEmail: session.user.email || "", displayName, updateProfile, setPassword: setAccountPassword, upgrade, signOut, purchaseBusy, accountMessage: message,
  }}>{children}</CommerceAccessContext.Provider>;
}
