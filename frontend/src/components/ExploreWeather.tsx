import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, Columns3, Compass, History as HistoryIcon, Lightbulb, Map as MapIcon, ShieldCheck } from "lucide-react";
import { IndiaWarnings } from "./IndiaWarnings";
import { WeatherNotifications } from "./WeatherNotifications";
import { CompareWeather } from "./CompareWeather";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fetchAlerts, fetchHistory, type History, type OfficialAlert } from "../api/explore";
import { forecastInsights, recommendations } from "../insightRules";
import { convertTemperature, dateLabel, readablePlaceName, type Forecast, type Location, type TemperatureUnit, type WindUnit } from "../weather";

const WeatherMap = lazy(() => import("./WeatherMap").then((module) => ({ default: module.WeatherMap })));
type View = "map" | "alerts" | "tips" | "history" | "compare";
const views = [
  { id: "map", label: "Weather map", icon: MapIcon },
  { id: "alerts", label: "Alerts", icon: AlertTriangle },
  { id: "tips", label: "Smart tips", icon: Lightbulb },
  { id: "history", label: "Historical analysis", icon: HistoryIcon },
  { id: "compare", label: "Compare cities", icon: Columns3 },
] as const;

export function ExploreWeather({ location, forecast, unit, windUnit, onSelect }: {
  location: Location; forecast: Forecast; unit: TemperatureUnit; windUnit: WindUnit; onSelect: (place: Location) => void;
}) {
  const [view, setView] = useState<View>("map");
  const [days, setDays] = useState(30);
  const [history, setHistory] = useState<History | null>(null);
  const [alerts, setAlerts] = useState<OfficialAlert[] | null>(null);
  const [status, setStatus] = useState("");
  const [retry, setRetry] = useState(0);
  const isUS = location.country_code?.toUpperCase() === "US";
  const isIndia = location.country_code?.toUpperCase() === "IN";

  useEffect(() => {
    const controller = new AbortController();
    setStatus("");
    if (view === "history") {
      setHistory(null);
      setStatus("Loading historical weather…");
      fetchHistory(location.latitude, location.longitude, days, controller.signal)
        .then((data) => { setHistory(data); setStatus(""); })
        .catch((error: unknown) => { if (!controller.signal.aborted) setStatus(error instanceof Error ? error.message : "History unavailable."); });
    } else if (view === "alerts" && isUS) {
      setAlerts(null);
      setStatus("Checking official alerts…");
      fetchAlerts(location.latitude, location.longitude, controller.signal)
        .then((data) => { setAlerts(data); setStatus(""); })
        .catch((error: unknown) => { if (!controller.signal.aborted) setStatus(error instanceof Error ? error.message : "Alerts unavailable."); });
    }
    return () => controller.abort();
  }, [view, days, isUS, location.latitude, location.longitude, retry]);

  const risks = forecastInsights(forecast);
  const tips = recommendations(forecast);
  const chart = useMemo(() => history?.daily.time.map((date, index) => ({
    date,
    mean: history.daily.temperature_2m_mean[index],
    high: history.daily.temperature_2m_max[index],
    low: history.daily.temperature_2m_min[index],
    rain: history.daily.precipitation_sum[index],
  })) ?? [], [history]);
  const validMeans = chart.flatMap((row) => row.mean == null ? [] : [row.mean]);
  const average = validMeans.length ? validMeans.reduce((sum, n) => sum + n, 0) / validMeans.length : null;
  const rainfall = chart.reduce((sum, row) => sum + (row.rain ?? 0), 0);

  return (
    <section className="explore-section" id="explore">
      <div className="section-heading">
        <div><div className="eyebrow">WEATHER TOOLS</div><h2>Explore weather</h2></div>
        <span className="details-asof"><Compass size={15} /> {readablePlaceName(location.name)}</span>
      </div>
      <div className="explore-panel">
        <div className="explore-tabs" role="group" aria-label="Explore weather tools">
          {views.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} aria-pressed={view === id} onClick={() => setView(id)}><Icon size={17} /> {label}</button>
          ))}
        </div>
        {view === "map" && <Suspense fallback={<p role="status">Loading map…</p>}><WeatherMap location={location} onSelect={onSelect} unit={unit} /></Suspense>}
        {view === "alerts" && <div className="explore-content">
          <h3>Forecast risk indicators</h3>
          <p>These indicators use forecast thresholds. Check your local weather authority for emergency guidance.</p>
          <div className="insight-grid">
            {risks.length ? risks.map((risk) => <article className="insight-card caution" key={risk.title}><AlertTriangle size={20} /><h4>{risk.title}</h4><p>{risk.detail}</p></article>)
              : <article className="insight-card"><ShieldCheck size={20} /><h4>No threshold indicators</h4><p>No selected forecast thresholds are currently exceeded. Local hazards may still exist.</p></article>}
          </div>
          <h3>Official alerts</h3>
          {isIndia ? <IndiaWarnings location={location} /> : !isUS ? <p>Check your local weather authority for issued warnings.</p>
            : status ? <p role="status">{status} <button type="button" className="explore-action" onClick={() => setRetry((n) => n + 1)}>Retry</button></p>
            : alerts?.length ? alerts.map((alert) => <article className="insight-card caution" key={alert.id}>
              <h4>{alert.event} · {alert.severity}</h4><p>{alert.headline}</p>
              <details><summary>Read alert details</summary><p className="alert-description">{alert.description}</p>{alert.instruction && <p className="alert-description">{alert.instruction}</p>}</details>
            </article>) : <p>No active National Weather Service alerts were returned for this point.</p>}
          {isUS && <p className="source-note">Official alerts from <a href="https://www.weather.gov/" target="_blank" rel="noreferrer">National Weather Service</a>.</p>}
        </div>}
        <div hidden={view !== "alerts"}><WeatherNotifications location={location} /></div>
        {view === "compare" && <CompareWeather location={location} unit={unit} windUnit={windUnit} />}
        {view === "tips" && <div className="explore-content">
          <h3>Suggestions for today</h3><p>Practical suggestions based on the current forecast for {readablePlaceName(location.name)}.</p>
          <div className="insight-grid">{tips.map((tip) => <article className="insight-card" key={tip.title}><Lightbulb size={20} /><h4>{tip.title}</h4><p>{tip.detail}</p></article>)}</div>
        </div>}
        {view === "history" && <div className="explore-content">
          <div className="history-heading"><div><h3>Historical weather</h3><p>Daily model estimates from the Open-Meteo archive.</p></div>
            <div className="explore-switch" role="group" aria-label="History period">{[30, 90].map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</button>)}</div>
          </div>
          {status && <p role="status">{status} <button type="button" className="explore-action" onClick={() => setRetry((n) => n + 1)}>Retry</button></p>}
          {history && <>
            <div className="history-stats">
              <article className="insight-card"><Activity size={18} /><h4>Mean temperature</h4><strong>{average == null ? "—" : `${convertTemperature(average, unit).toFixed(1)}°${unit}`}</strong></article>
              <article className="insight-card"><h4>Total precipitation</h4><strong>{rainfall.toFixed(1)} mm</strong></article>
              <article className="insight-card"><h4>Period</h4><strong>{dateLabel(history.start)} – {dateLabel(history.end)}</strong></article>
            </div>
            <div className="history-chart" aria-label="Daily temperature trends">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ top: 12, right: 12, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke="#e1e9e3" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(value: string) => dateLabel(value)} interval={Math.floor(chart.length / 6)} />
                  <YAxis tickFormatter={(value: number) => `${Math.round(convertTemperature(value, unit))}°`} width={45} />
                  <Tooltip labelFormatter={(value: string) => dateLabel(value)} formatter={(value: number) => `${convertTemperature(value, unit).toFixed(1)}°${unit}`} />
                  <Line dataKey="high" name="High" stroke="#c87a50" dot={false} connectNulls={false} />
                  <Line dataKey="mean" name="Mean" stroke="#388275" strokeWidth={2.5} dot={false} connectNulls={false} />
                  <Line dataKey="low" name="Low" stroke="#628eb2" dot={false} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="source-note">High · Mean · Low daily temperatures. Archive ends five days ago to allow for data availability.</p>
          </>}
        </div>}
      </div>
    </section>
  );
}
