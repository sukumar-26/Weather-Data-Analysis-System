import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, MapPin, Share2, X } from "lucide-react";
import { fetchMap, type MapSample } from "../api/explore";
import { fetchForecast } from "../api/weather";
import { findNearbyPlace, getSharedPins, publishPin, removePin, renamePin, type NearbyPlace, type SharedPin } from "../api/pins";
import { bearingFrom, coordinateLabel } from "../coordinates";
import { convertTemperature, describeWeather, readablePlaceName, storageValue, type CurrentWeather, type Location, type TemperatureUnit } from "../weather";

type Layer = "temperature" | "rain" | "wind";

export function WeatherMap({ location, onSelect, unit }: { location: Location; onSelect: (place: Location) => void; unit: TemperatureUnit }) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const sharedMarkers = useRef<L.LayerGroup | null>(null);
  const selectedMarker = useRef<L.Marker | null>(null);
  const [viewport, setViewport] = useState({ lat: location.latitude, lon: location.longitude, span: 0.5 });
  const [samples, setSamples] = useState<MapSample[]>([]);
  const [layer, setLayer] = useState<Layer>("temperature");
  const [picked, setPicked] = useState<{ lat: number; lon: number; shared?: SharedPin } | null>(null);
  const [nearby, setNearby] = useState<NearbyPlace | null>(null);
  const [placeStatus, setPlaceStatus] = useState("");
  const [shared, setShared] = useState<SharedPin[]>([]);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<SharedPin[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const [sharing, setSharing] = useState(false);
  const [pinName, setPinName] = useState("");
  const [tokens, setTokens] = useState<Record<string, string>>(() => storageValue("skycast.pinTokens", {}));
  const [preview, setPreview] = useState<CurrentWeather | null>(null);
  const [previewStatus, setPreviewStatus] = useState("");
  const [previewRetry, setPreviewRetry] = useState(0);
  const [mapRetry, setMapRetry] = useState(0);
  const [status, setStatus] = useState("Loading map weather…");

  useEffect(() => {
    if (!element.current) return;
    const instance = L.map(element.current, { scrollWheelZoom: false }).setView([location.latitude, location.longitude], 7);
    map.current = instance;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance);
    markers.current = L.layerGroup().addTo(instance);
    sharedMarkers.current = L.layerGroup().addTo(instance);
    const update = () => {
      const center = instance.getCenter().wrap();
      const span = Math.max(0.05, Math.min(10, (instance.getBounds().getEast() - instance.getBounds().getWest()) / 4));
      setViewport({ lat: +center.lat.toFixed(3), lon: +center.lng.toFixed(3), span: +span.toFixed(3) });
    };
    instance.on("moveend", update);
    instance.on("click", (event: L.LeafletMouseEvent) => setPicked({ lat: event.latlng.lat, lon: event.latlng.wrap().lng }));
    update();
    return () => { instance.remove(); map.current = null; markers.current = null; sharedMarkers.current = null; };
    // The map is recentered separately when the selected place changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    map.current?.setView([location.latitude, location.longitude], 7);
    setPicked(null);
  }, [location.latitude, location.longitude]);

  useEffect(() => {
    const controller = new AbortController();
    const load = () => getSharedPins(controller.signal).then(setShared).catch(() => {});
    void load();
    const interval = window.setInterval(load, 30000);
    return () => { window.clearInterval(interval); controller.abort(); };
  }, []);

  useEffect(() => {
    if (!query.trim()) { setMatches(null); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getSharedPins(controller.signal, query.trim()).then(setMatches).catch(() => {
        if (!controller.signal.aborted) setShareStatus("Shared place search is unavailable.");
      });
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);

  useEffect(() => {
    const group = sharedMarkers.current;
    if (!group) return;
    group.clearLayers();
    for (const item of shared) {
      const label = document.createElement("span");
      label.textContent = readablePlaceName(item.name);
      const icon = L.divIcon({ className: "shared-map-dot", html: "<span></span>", iconSize: [14, 14], iconAnchor: [7, 7] });
      L.marker([item.latitude, item.longitude], { icon, title: item.name })
        .bindTooltip(label, { permanent: true, direction: "top", className: "shared-map-label" })
        .on("click", () => setPicked({ lat: item.latitude, lon: item.longitude, shared: item }))
        .addTo(group);
    }
  }, [shared]);

  useEffect(() => {
    setNearby(null);
    setPinName("");
    if (!picked) { setPlaceStatus(""); return; }
    if (picked.shared) { setPlaceStatus(""); return; }
    const controller = new AbortController();
    setPlaceStatus("Finding nearby place…");
    findNearbyPlace(picked.lat, picked.lon, controller.signal)
      .then((result) => { setNearby(result); setPlaceStatus(""); })
      .catch(() => { if (!controller.signal.aborted) setPlaceStatus("Place lookup unavailable. You can enter a name."); });
    return () => controller.abort();
  }, [picked]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    let attempts = 0;
    setSamples([]);
    setStatus("Loading map weather…");
    function loadSamples() {
      attempts++;
      fetchMap(viewport.lat, viewport.lon, viewport.span, controller.signal)
        .then((data) => { setSamples(data); setStatus(""); })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          if (attempts < 3) {
            setStatus("Retrying map weather…");
            timer = window.setTimeout(loadSamples, attempts * 1200);
          } else {
            setSamples([]);
            setStatus(error instanceof Error ? error.message : "Map weather is unavailable.");
          }
        });
    }
    timer = window.setTimeout(loadSamples, 600);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [viewport, mapRetry]);

  useEffect(() => {
    const group = markers.current;
    if (!group) return;
    group.clearLayers();
    for (const sample of samples) {
      const value = layer === "temperature" ? sample.temperature_2m : layer === "rain" ? sample.precipitation : sample.wind_speed_10m;
      if (value == null) continue;
      const unit = layer === "temperature" ? "°C" : layer === "rain" ? " mm" : " km/h";
      const icon = L.divIcon({
        className: "map-sample",
        html: `<span>${Math.round(value * 10) / 10}${unit}</span>`,
        iconSize: [74, 30], iconAnchor: [37, 15],
      });
      L.marker([sample.latitude, sample.longitude], { icon, title: `${value}${unit}` })
        .on("click", () => setPicked({ lat: sample.latitude, lon: sample.longitude }))
        .addTo(group);
    }
  }, [samples, layer]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !picked) return;
    const icon = L.divIcon({
      className: "selected-map-pin",
      html: '<svg viewBox="0 0 32 42" aria-hidden="true"><path d="M16 1a15 15 0 0 0-15 15c0 11 15 25 15 25s15-14 15-25A15 15 0 0 0 16 1Z" fill="#bd573d" stroke="white" stroke-width="2"/><circle cx="16" cy="16" r="5" fill="white"/></svg>',
      iconSize: [32, 42], iconAnchor: [16, 41],
    });
    const marker = L.marker([picked.lat, picked.lon], {
      icon, draggable: true, keyboard: true, title: "Selected weather location", zIndexOffset: 1000,
    }).addTo(instance);
    selectedMarker.current = marker;
    marker.on("dragend", () => {
      const point = marker.getLatLng().wrap();
      setPicked({ lat: point.lat, lon: point.lng });
    });
    return () => { marker.remove(); selectedMarker.current = null; };
  }, [picked]);

  useEffect(() => {
    const marker = selectedMarker.current;
    if (!marker || !picked) return;
    const label = document.createElement("span");
    label.textContent = readablePlaceName(picked.shared?.name || pinName.trim() || nearby?.name || "Selected point");
    marker.unbindTooltip().bindTooltip(label, { permanent: true, direction: "top", className: "shared-map-label" });
  }, [picked, nearby, pinName]);

  useEffect(() => {
    setPreview(null);
    if (!picked) { setPreviewStatus(""); return; }
    const controller = new AbortController();
    setPreviewStatus("Loading weather for this pin…");
    const timer = window.setTimeout(() => {
      fetchForecast(picked.lat, picked.lon, controller.signal)
        .then((forecast) => { setPreview(forecast.current); setPreviewStatus(""); })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setPreviewStatus(error instanceof Error ? error.message : "Weather is unavailable for this point.");
        });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [picked, previewRetry]);

  function selectCenter() {
    const center = map.current?.getCenter().wrap();
    if (center) setPicked({ lat: center.lat, lon: center.lng });
  }

  function saveTokens(updated: Record<string, string>) {
    setTokens(updated);
    try { localStorage.setItem("skycast.pinTokens", JSON.stringify(updated)); } catch { /* Storage may be disabled. */ }
  }

  async function shareSelected() {
    if (!picked || sharing) return;
    setSharing(true);
    setShareStatus("");
    try {
      const result = await publishPin(picked.lat, picked.lon, pinName.trim() || nearby?.name || "Unnamed location");
      const { delete_token, ...item } = result;
      saveTokens({ ...tokens, [item.id]: delete_token });
      setShared((previous) => [item, ...previous.filter((entry) => entry.id !== item.id)].slice(0, 200));
      setPicked({ lat: item.latitude, lon: item.longitude, shared: item });
      setShareStatus("Pin shared with other visitors.");
    } catch (error) {
      setShareStatus(error instanceof Error ? error.message : "Could not share the pin.");
    } finally { setSharing(false); }
  }

  async function removeShared(item: SharedPin) {
    const token = tokens[item.id];
    if (!token) return;
    try {
      await removePin(item.id, token);
      const updated = { ...tokens };
      delete updated[item.id];
      saveTokens(updated);
      setShared((previous) => previous.filter((entry) => entry.id !== item.id));
      setMatches((previous) => previous?.filter((entry) => entry.id !== item.id) ?? null);
      if (picked?.shared?.id === item.id) setPicked(null);
      setShareStatus("Shared pin removed.");
    } catch (error) {
      setShareStatus(error instanceof Error ? error.message : "Could not remove the pin.");
    }
  }

  async function saveName(item: SharedPin) {
    if (!tokens[item.id] || !editName.trim()) return;
    try {
      const updated = await renamePin(item.id, tokens[item.id], editName);
      setShared((previous) => previous.map((entry) => entry.id === item.id ? updated : entry));
      setMatches((previous) => previous?.map((entry) => entry.id === item.id ? updated : entry) ?? null);
      if (picked?.shared?.id === item.id) setPicked({ lat: updated.latitude, lon: updated.longitude, shared: updated });
      setEditing(null); setShareStatus("Shared pin renamed.");
    } catch (error) { setShareStatus(error instanceof Error ? error.message : "Could not rename this pin."); }
  }

  const displayName = picked?.shared?.name || pinName.trim() || nearby?.name || "Unnamed location";
  const bearing = picked ? bearingFrom(location.latitude, location.longitude, picked.lat, picked.lon) : null;

  return (
    <div className="explore-map">
      <div className="explore-toolbar">
        <div className="explore-switch" role="group" aria-label="Map weather layer">
          {(["temperature", "rain", "wind"] as const).map((item) => (
            <button type="button" key={item} aria-pressed={layer === item} onClick={() => setLayer(item)}>{item}</button>
          ))}
        </div>
        <button className="explore-action map-center-button" type="button" onClick={selectCenter}>
          <Crosshair size={16} /> Select map center
        </button>
      </div>
      <p className="map-instructions"><MapPin size={16} /> Click anywhere on the map to drop a pin. Drag the pin to adjust its position.</p>
      <div ref={element} className="leaflet-weather-map" aria-label="Interactive weather map" />
      {status && <p role="status">{status} {status !== "Loading map weather…" && status !== "Retrying map weather…" &&
        <button className="explore-action" type="button" onClick={() => setMapRetry((n) => n + 1)}>Retry map weather</button>}</p>}
      {picked ? <div className="pin-preview" aria-live="polite">
        <div className="pin-preview-heading">
          <span className="pin-preview-icon"><MapPin size={20} /></span>
          <div><small>Pinned location</small><strong>{readablePlaceName(displayName)}</strong><small>{coordinateLabel(picked.lat, picked.lon)}</small></div>
          <button className="pin-clear" type="button" aria-label="Remove selected pin" onClick={() => setPicked(null)}><X size={17} /></button>
        </div>
        {placeStatus && <p role="status">{placeStatus}</p>}
        {!picked.shared && nearby && <p className="pin-location-detail">Nearest indexed city · {nearby.distance_km.toFixed(1)} km away</p>}
        <p className="pin-location-detail">{bearing
          ? `Direction from ${readablePlaceName(location.name)} · ${bearing.direction} (${bearing.degrees}°)`
          : `At ${readablePlaceName(location.name)}`}</p>
        {previewStatus && <p role="status">{previewStatus} {previewStatus !== "Loading weather for this pin…" && <button className="explore-action" type="button" onClick={() => setPreviewRetry((n) => n + 1)}>Retry</button>}</p>}
        {preview && <div className="pin-preview-weather">
          <strong>{Math.round(convertTemperature(preview.temperature_2m, unit))}°{unit}</strong>
          <span>{describeWeather(preview.weather_code, preview.is_day === 1).name} · Feels like {Math.round(convertTemperature(preview.apparent_temperature, unit))}°{unit}</span>
        </div>}
        <div className="pin-actions">
        <button className="explore-action" type="button" onClick={() => onSelect({
          id: null, name: displayName,
          latitude: picked.lat, longitude: picked.lon,
          country_code: picked.shared?.country_code ?? nearby?.country_code,
          admin1: nearby?.region, admin2: nearby?.district,
        })}>View full forecast</button>
        {!picked.shared && <>
          <label className="pin-name-label">Name for shared pin
            <input value={pinName} maxLength={80} placeholder={nearby?.name || "Enter a place name"} onChange={(event) => setPinName(event.target.value)} />
          </label>
          <button className="explore-action" type="button"
            disabled={sharing || placeStatus === "Finding nearby place…" || (!pinName.trim() && !nearby)}
            onClick={shareSelected}><Share2 size={15} /> {sharing ? "Sharing…" : "Share pin"}</button>
        </>}
        </div>
        {!picked.shared && <p className="pin-location-detail">Sharing makes the name and exact coordinates visible to all visitors.</p>}
      </div> : <div className="map-footer">Select a weather marker, click the map, or select its center to see a forecast.</div>}
      {shareStatus && <p role="status">{shareStatus}</p>}
      <section className="shared-pins-list" aria-label="Shared places">
        <h3>Shared places</h3>
        <p>Named pins shared by visitors appear on the map and in this list.</p>
        <label className="tool-field">Search shared places<input type="search" value={query} maxLength={80} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name" /></label>
        {(query.trim() ? matches : shared)?.length === 0 ? <p>No shared pins found.</p> : (query.trim() ? matches ?? [] : shared).slice(0, 20).map((item) => (
          <div className="shared-pin-row" key={item.id}>
            <button type="button" onClick={() => {
              map.current?.setView([item.latitude, item.longitude], 10);
              setPicked({ lat: item.latitude, lon: item.longitude, shared: item });
            }}><MapPin size={16} /><span><strong>{readablePlaceName(item.name)}</strong><small>{coordinateLabel(item.latitude, item.longitude)}</small></span></button>
            {tokens[item.id] && (editing === item.id ? <div className="pin-edit">
              <input aria-label="New pin name" value={editName} maxLength={80} onChange={(event) => setEditName(event.target.value)} />
              <button type="button" onClick={() => saveName(item)}>Save</button><button type="button" onClick={() => setEditing(null)}>Cancel</button>
            </div> : <><button className="remove-shared-pin" type="button" onClick={() => { setEditing(item.id); setEditName(item.name); }}>Rename</button>
              <button className="remove-shared-pin" type="button" onClick={() => removeShared(item)}>Remove</button></>)}
          </div>
        ))}
      </section>
      <p className="source-note">Nearby city names from <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>.</p>
    </div>
  );
}
