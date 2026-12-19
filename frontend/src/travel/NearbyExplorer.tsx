import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Compass, MapPin, Search, Sun } from "lucide-react";
import { travelApi } from "../travel";
import type { MapPoint, NearbyPlace } from "./nearby";

const NearbyMap = lazy(() => import("./NearbyMap").then((module) => ({ default: module.NearbyMap })));
const DEFAULT_CENTER: MapPoint = { name: "Visakhapatnam", latitude: 17.6801, longitude: 83.2016 };
const CATEGORIES = ["All", "Heritage", "Nature", "Beach", "Museum", "Attraction"];

export function NearbyExplorer({ onWeather }: { onWeather: (place: MapPoint) => void }) {
  const [center, setCenter] = useState<MapPoint>(DEFAULT_CENTER);
  const [radius, setRadius] = useState(25);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState<NearbyPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [live, setLive] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [category, setCategory] = useState("All");
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = list.current;
    const item = panel?.querySelector<HTMLElement>(".nearby-item.is-selected");
    if (!panel || !item) return;
    const top = item.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
    if (top < panel.scrollTop || top > panel.scrollTop + panel.clientHeight - 45) panel.scrollTop = top;
  }, [selected]);

  useEffect(() => {
    if (!search) return;
    const controller = new AbortController();
    setSearching(true); setSearchError(""); setMatches([]);
    travelApi<NearbyPlace[]>("/travel/search?q=" + encodeURIComponent(search), "GET", undefined, controller.signal)
      .then(setMatches)
      .catch((err: unknown) => { if (!controller.signal.aborted) setSearchError(err instanceof Error ? err.message : "Search unavailable."); })
      .finally(() => { if (!controller.signal.aborted) setSearching(false); });
    return () => controller.abort();
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(""); setPlaces([]); setSelected(null);
    const params = new URLSearchParams({ latitude: String(center.latitude), longitude: String(center.longitude), radius: String(radius), refresh: String(live) });
    travelApi<{ places: NearbyPlace[] }>("/travel/nearby?" + params, "GET", undefined, controller.signal)
      .then((result) => setPlaces(result.places))
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Nearby places unavailable."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [center.latitude, center.longitude, radius, retry, live]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = query.trim();
    if (value.length < 2) { setSearchError("Enter at least two characters."); return; }
    if (value === search) { setSearch(""); window.setTimeout(() => setSearch(value), 0); }
    else setSearch(value);
  }
  function choose(point: MapPoint) {
    setCenter({ name: point.name, latitude: point.latitude, longitude: point.longitude });
    setSearch(""); setMatches([]); setSearchError(""); setSearching(false); setQuery("");
    setCategory("All");
    setLive(false);
  }
  function selectMapPoint(point: MapPoint) {
    choose(point);
    const params = new URLSearchParams({ latitude: String(point.latitude), longitude: String(point.longitude) });
    travelApi<{ name: string; distance_km: number } | null>("/places/nearby?" + params)
      .then((place) => {
        if (!place || place.distance_km > 5) return;
        setCenter((current) => current.latitude === point.latitude && current.longitude === point.longitude
          ? { ...current, name: "Near " + place.name } : current);
      }).catch(() => {});
  }
  const visible = places.filter((place) => category === "All" || place.category === category);
  const active = visible.find((place) => place.id === selected);

  return <section className="nearby-explorer" aria-labelledby="nearby-heading">
    <div className="nearby-heading"><div><span className="travel-kicker"><Compass size={16} /> INTERACTIVE EXPLORER</span>
      <h2 id="nearby-heading" tabIndex={-1}>Find places nearby</h2>
      <p>Search a city or landmark, or select any point on the map to discover nearby attractions.</p></div></div>
    <form className="nearby-toolbar" onSubmit={submit}>
      <label className="travel-search"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)}
        aria-label="Search city or landmark" placeholder="Search city or landmark, e.g. Kakinada" maxLength={80} /></label>
      <button className="travel-primary" type="submit">Search places</button>
      <label className="nearby-radius">Search radius <select value={radius} onChange={(event) => { setRadius(Number(event.target.value)); setLive(false); }}>
        {[5, 15, 25, 50].map((value) => <option key={value} value={value}>{value} km</option>)}
      </select></label>
    </form>
    {(search || searchError) && <div className="nearby-search-results" aria-live="polite">
      {searching ? <p>Searching locations…</p> : searchError ? <p role="alert">{searchError}</p>
        : matches.length ? <><p>Select a location to explore</p>{matches.map((place) =>
          <button type="button" key={place.id} onClick={() => choose(place)}><MapPin size={16} /><span><strong>{place.name}</strong> {place.description && <small>{place.description}</small>}</span></button>)}</>
        : <p>No locations found. Try a city, landmark, or a different spelling.</p>}
      <button className="nearby-dismiss" type="button" onClick={() => { setSearch(""); setSearchError(""); setSearching(false); }}>Close results</button>
    </div>}
    <div className="nearby-layout">
      <div className="nearby-map-panel">
        <Suspense fallback={<div className="nearby-map nearby-map-loading">Loading map…</div>}>
          <NearbyMap center={center} radius={radius} places={visible} selected={selected} onPoint={selectMapPoint}
            onPlace={(place) => setSelected(place.id)} />
        </Suspense>
        <div className="nearby-map-caption"><MapPin size={16} /> <strong>{center.name}</strong>
          <span>{center.latitude.toFixed(4)}°, {center.longitude.toFixed(4)}°</span></div>
      </div>
      <div className="nearby-list-panel">
        <div className="nearby-list-header"><h3>Attractions within {radius} km</h3>
          <p>Ranked by recent Wikipedia interest when available.</p>
          {places[0]?.snapshot_date && <p>Saved data · {places[0].snapshot_date} · <button className="nearby-refresh" onClick={() => { setLive(true); setRetry((n) => n + 1); }}>Refresh live</button></p>}
          <div className="filter-chips nearby-filters">{CATEGORIES.map((item) => <button key={item} aria-pressed={category === item}
            onClick={() => { setCategory(item); setSelected(null); }}>{item}</button>)}</div>
        </div>
        <div className="nearby-list" ref={list} aria-live="polite">
          {loading ? <p className="nearby-message">Finding nearby attractions…</p>
            : error ? <div className="nearby-message" role="alert"><p>{error}</p><button className="travel-secondary" onClick={() => setRetry((n) => n + 1)}>Retry</button></div>
            : !visible.length ? <p className="nearby-message">No matching attractions found. Increase the radius or select another point.</p>
            : visible.map((place) => <article key={place.id} className={"nearby-item" + (selected === place.id ? " is-selected" : "")}>
              <button className="nearby-item-select" aria-pressed={selected === place.id} onClick={() => setSelected(place.id)}>
                <MapPin size={17} /><span><strong>{place.name}</strong><small>{place.category} · {place.distance_km?.toFixed(1)} km away</small></span>
              </button>
              {selected === place.id && <div className="nearby-item-details">
                {place.description && <p>{place.description}</p>}
                <p>{place.views_7d !== null ? place.views_7d.toLocaleString() + " Wikipedia views in 7 days" : "Recent view count unavailable"}</p>
                <a href={place.url} target="_blank" rel="noreferrer">Read guide <ArrowUpRight size={14} /></a>
                <button onClick={() => onWeather(place)}><Sun size={15} /> Weather</button>
                <button onClick={() => choose(place)}><Compass size={15} /> Explore around here</button>
              </div>}
            </article>)}
        </div>
      </div>
    </div>
    {active && <span className="nearby-selection-note">Selected on map · {active.name}</span>}
    <p className="nearby-attribution">Place information from <a href="https://en.wikipedia.org/" target="_blank" rel="noreferrer">Wikipedia</a> and
      {" "}<a href="https://www.wikidata.org/" target="_blank" rel="noreferrer">Wikidata</a>. Article views indicate online interest and do not measure visitor numbers.</p>
  </section>;
}
