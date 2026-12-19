import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { apiGet } from "../api/weather";
import { readablePlaceName, type Location } from "../weather";

interface District {
  id: string;
  district: string;
  issue_date: string;
  issue_time_utc: string;
  stale: boolean;
  days: Array<{ day: number; color: string; warnings: string[] }>;
}
interface WarningResponse { configured: boolean; districts: District[] }

const normalize = (value: string) => readablePlaceName(value).trim().toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export function IndiaWarnings({ location }: { location: Location }) {
  const [data, setData] = useState<WarningResponse | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError(""); setSelected("");
    apiGet<WarningResponse>("/api/india/warnings", controller.signal)
      .then((result) => {
        setData(result);
        const district = location.admin2;
        if (district) {
          const matches = result.districts.filter((entry) => normalize(entry.district) === normalize(district));
          if (matches.length === 1) setSelected(matches[0].id);
        }
      })
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "IMD warnings unavailable."); });
    return () => controller.abort();
  }, [location.admin2, location.latitude, location.longitude, retry]);
  const district = useMemo(() => data?.districts.find((entry) => entry.id === selected), [data, selected]);
  return <div className="imd-warnings">
    <h4>India district warnings</h4>
    <p>Official district bulletins from the India Meteorological Department. <a href="https://mausam.imd.gov.in/" target="_blank" rel="noreferrer">Open IMD <ExternalLink size={13} /></a></p>
    {error ? <p role="status">{error} <button className="explore-action" onClick={() => setRetry((n) => n + 1)}>Retry</button></p>
      : !data ? <p role="status">Loading IMD warnings…</p>
      : !data.configured ? <p className="notice">IMD warnings are unavailable until the site operator configures an IMD API key. Check the official IMD site for current warnings.</p>
      : <>
        <label className="tool-field">District
          <select value={selected} onChange={(event) => setSelected(event.target.value)}>
            <option value="">Select a district</option>
            {data.districts.map((entry) => <option key={entry.id} value={entry.id}>{entry.district}</option>)}
          </select>
        </label>
        {!district ? <p>Select the district for your location to view its bulletin.</p> : <>
          <p>{district.district} · Issued {district.issue_date || "date unavailable"} {district.issue_time_utc && `· ${district.issue_time_utc} UTC`}</p>
          {district.stale && <p className="notice"><AlertTriangle size={16} /> This bulletin may be out of date. Check IMD directly.</p>}
          <div className="insight-grid">{district.days.map((day) => <article className="insight-card" key={day.day}>
            <span className={`warning-color warning-${day.color.toLowerCase()}`}>{day.color}</span>
            <h4>Day {day.day}</h4><p>{day.warnings.length ? day.warnings.join(", ") : "No warning codes supplied."}</p>
          </article>)}</div>
        </>}
      </>}
  </div>;
}
