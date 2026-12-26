import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import CommerceGate from "./CommerceGate";
import ComingSoon from "./ComingSoon";
import "./index.css";
import "./commerce.css";

function LaunchRouter() {
  const [launchDay, setLaunchDay] = React.useState(() => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date());
    const date = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${date.year}-${date.month}-${date.day}` >= "2026-12-28";
  });

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
      }).formatToParts(new Date());
      const date = Object.fromEntries(parts.map((part) => [part.type, part.value]));
      setLaunchDay(`${date.year}-${date.month}-${date.day}` >= "2026-12-28");
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Keep the full application available on staging hosts only.
  // Production deploylab.live remains on the Coming Soon page until launch day.
  const host = window.location.hostname;
  const isStagingHost =
    host === "staging.deploylab.live" ||
    host === "gajulatechi27.github.io";
  return launchDay || isStagingHost ? <CommerceGate><App /></CommerceGate> : <ComingSoon />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><LaunchRouter /></React.StrictMode>
);
