import { useState } from "react";
import { Bookmark, LocateFixed, Trash2 } from "lucide-react";
import { findNearbyPlace } from "../api/pins";
import { readablePlaceName, storageValue, type Location } from "../weather";

function samePlace(a: Location, b: Location) {
  return Math.abs(a.latitude - b.latitude) < 0.0001 && Math.abs(a.longitude - b.longitude) < 0.0001;
}

export function PlaceTools({ location, onSelect }: { location: Location; onSelect: (place: Location) => void }) {
  const [saved, setSaved] = useState<Location[]>(() => {
    const stored = storageValue<Location[]>("skycast.favorites", []);
    return Array.isArray(stored) ? stored.filter((item) => typeof item?.name === "string" && Number.isFinite(item.latitude) && Number.isFinite(item.longitude)) : [];
  });
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [locating, setLocating] = useState(false);
  const isSaved = saved.some((item) => samePlace(item, location));

  function update(items: Location[]) {
    setSaved(items);
    try { localStorage.setItem("skycast.favorites", JSON.stringify(items)); }
    catch { setStatus("Your browser could not save these places between visits."); }
  }

  function toggleSaved() {
    if (isSaved) update(saved.filter((item) => !samePlace(item, location)));
    else if (saved.length < 30) update([...saved, location]);
    else setStatus("You can save up to 30 places.");
  }

  function locate() {
    if (!navigator.geolocation || !window.isSecureContext) {
      setStatus("Location detection requires a secure connection and a browser with location support.");
      return;
    }
    setLocating(true);
    setStatus("Requesting your location…");
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 5000);
      const nearby = await findNearbyPlace(coords.latitude, coords.longitude, controller.signal).catch(() => null);
      window.clearTimeout(timeout);
      onSelect({
        id: null, name: nearby ? `Near ${readablePlaceName(nearby.name)}` : "Current location",
        latitude: coords.latitude, longitude: coords.longitude, country_code: nearby?.country_code,
        admin1: nearby?.region, admin2: nearby?.district,
      });
      setLocating(false);
      setStatus(`Location selected. Device accuracy is approximately ${Math.round(coords.accuracy)} m.`);
    }, (error) => {
      setLocating(false);
      setStatus(error.code === 1 ? "Location permission was denied. You can still search for a city." : "Your location could not be determined. Try again or search for a city.");
    }, { timeout: 15000, maximumAge: 60000, enableHighAccuracy: false });
  }

  return (
    <div className="place-tools">
      <div className="place-tools-actions">
        <button type="button" onClick={locate} disabled={locating}><LocateFixed size={16} /> {locating ? "Locating…" : "Use my location"}</button>
        <button type="button" aria-pressed={isSaved} onClick={toggleSaved}><Bookmark size={16} fill={isSaved ? "currentColor" : "none"} /> {isSaved ? "Saved" : "Save place"}</button>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Saved places ({saved.length})</button>
      </div>
      {status && <p role="status">{status}</p>}
      {open && <div className="saved-places">
        {saved.length === 0 ? <p>Save a city or map pin to find it here later.</p> : saved.map((item) => (
          <div className="saved-place-row" key={`${item.latitude},${item.longitude}`}>
            <button type="button" onClick={() => { onSelect(item); setOpen(false); }}><Bookmark size={15} /> {readablePlaceName(item.name)}</button>
            <button type="button" aria-label={`Remove ${item.name} from saved places`} onClick={() => update(saved.filter((entry) => !samePlace(entry, item)))}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>}
    </div>
  );
}
