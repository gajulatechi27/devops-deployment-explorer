import React, { useEffect, useState } from "react";

function isLaunchDayInIndia() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const date = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${date.year}-${date.month}-${date.day}` >= "2026-12-28";
}

export default function ComingSoon() {
  const [launched, setLaunched] = useState(isLaunchDayInIndia);

  useEffect(() => {
    const timer = window.setInterval(() => setLaunched(isLaunchDayInIndia()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (launched) return null;

  return (
    <main style={{
      minHeight: "100vh", boxSizing: "border-box", display: "flex", alignItems: "center",
      justifyContent: "center", padding: "40px 20px", color: "#10233f",
      background: "radial-gradient(circle at 8% 8%, #d9fff2 0, transparent 28%), radial-gradient(circle at 92% 92%, #dcecff 0, transparent 30%), #f8fbff",
      fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    }}>
      <section style={{ width: "100%", maxWidth: 760, textAlign: "center" }}>
        <img src="/deploylab-logo.svg" alt="DeployLab" style={{ width: 220, maxWidth: "70%", height: "auto", marginBottom: 30 }} />
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 8, padding: "9px 15px",
          borderRadius: 999, background: "#e5f8f2", color: "#087f68", fontSize: 12,
          fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase",
        }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#10b981" }} />
          Launching soon
        </div>
        <h1 style={{ fontSize: "clamp(42px, 8vw, 76px)", lineHeight: 1.04, letterSpacing: "-0.055em", margin: "24px 0 18px", fontWeight: 850 }}>
          DevOps is about to get <span style={{ color: "#0d9b83" }}>hands-on.</span>
        </h1>
        <p style={{ maxWidth: 610, margin: "0 auto", color: "#52647a", fontSize: "clamp(16px, 2.5vw, 20px)", lineHeight: 1.7 }}>
          Explore interactive deployment simulations for Terraform, Kubernetes, CI/CD and cloud infrastructure.
        </p>
        <div style={{
          margin: "34px auto 20px", padding: "24px 28px", maxWidth: 420,
          borderRadius: 24, background: "#10233f", color: "white",
          boxShadow: "0 22px 55px rgba(16,35,63,.18)",
        }}>
          <div style={{ color: "#9bdccd", fontSize: 12, fontWeight: 800, letterSpacing: ".16em", textTransform: "uppercase" }}>Official launch</div>
          <div style={{ fontSize: "clamp(30px, 6vw, 44px)", fontWeight: 850, marginTop: 8 }}>28 December 2026</div>
          <div style={{ color: "#c2d0df", fontSize: 14, marginTop: 8 }}>A new way to practise DevOps starts here.</div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, margin: "26px 0" }}>
          {["Terraform", "Kubernetes", "CI/CD", "Cloud", "Security", "Observability"].map((item) => (
            <span key={item} style={{ padding: "10px 15px", border: "1px solid #d7e6e8", borderRadius: 999, background: "rgba(255,255,255,.8)", color: "#25445b", fontSize: 13, fontWeight: 700 }}>{item}</span>
          ))}
        </div>
        <div style={{ color: "#087f68", fontWeight: 800, fontSize: 17 }}>Learn DevOps by doing.</div>
        <div style={{ color: "#718096", fontSize: 14, marginTop: 10 }}>deploylab.live</div>
        <div style={{ color: "#91a0b2", fontSize: 12, marginTop: 30 }}>Deployment engineering, made interactive.</div>
      </section>
    </main>
  );
}
