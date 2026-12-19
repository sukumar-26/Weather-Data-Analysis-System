import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { fetchForecast } from "../api/weather";
import { forecastInsights } from "../insightRules";
import { storageValue, type Location } from "../weather";

export function WeatherNotifications({ location }: { location: Location }) {
  const supported = typeof Notification !== "undefined" && window.isSecureContext;
  const [enabled, setEnabled] = useState(() => storageValue("skycast.notifications", false));
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!enabled || !supported || Notification.permission !== "granted") return;
    const controller = new AbortController();
    async function check() {
      try {
        const forecast = await fetchForecast(location.latitude, location.longitude, controller.signal, true);
        if (controller.signal.aborted) return;
        const day = forecast.current.time.slice(0, 10);
        const key = `skycast.notified.${location.latitude},${location.longitude}.${day}`;
        const sent = storageValue<string[]>(key, []);
        const risks = forecastInsights(forecast).filter((risk) => risk.level === "caution" && !sent.includes(risk.title));
        if (risks.length) {
          new Notification(`SkyCast forecast · ${location.name}`, { body: risks.map((risk) => risk.title).join(" · ") + ". Check local official warnings." });
          try { localStorage.setItem(key, JSON.stringify([...sent, ...risks.map((risk) => risk.title)])); } catch { /* Storage may be unavailable. */ }
        }
      } catch { /* A later check can retry. */ }
    }
    void check();
    const interval = window.setInterval(check, 15 * 60 * 1000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [enabled, supported, location.latitude, location.longitude, location.name]);

  async function toggle() {
    if (enabled) {
      setEnabled(false);
      try { localStorage.setItem("skycast.notifications", "false"); } catch { /* Storage may be unavailable. */ }
      setStatus("Notifications turned off.");
      return;
    }
    if (!supported) { setStatus("Browser notifications require a supported browser and a secure connection."); return; }
    const permission = await Notification.requestPermission().catch(() => "denied" as const);
    if (permission !== "granted") { setStatus("Notification permission was not granted. Check your browser settings."); return; }
    setEnabled(true);
    try { localStorage.setItem("skycast.notifications", "true"); } catch { /* Storage may be unavailable. */ }
    setStatus("Notifications are on while this page is open.");
  }
  return <div className="notification-tools">
    <h4>Browser notifications</h4>
    <p>Opt in to forecast risk reminders for the selected place. This page must remain open. Official warnings may differ.</p>
    <button className="explore-action" type="button" onClick={toggle}>{enabled ? <BellOff size={16} /> : <Bell size={16} />} {enabled ? "Turn off notifications" : "Enable notifications"}</button>
    {status && <p role="status">{status}</p>}
  </div>;
}
