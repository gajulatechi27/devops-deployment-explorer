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

  // TEMPORARY: allow full production build on deploylab.live for founder QA.
  // Remove this hostname override after testing to restore Coming Soon before launch.
  const isTemporaryLiveTest = window.location.hostname === "deploylab.live";
  return launchDay || isTemporaryLiveTest
    ? <CommerceGate><App /></CommerceGate>
    : <ComingSoon />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><LaunchRouter /></React.StrictMode>
);
