import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, MapPin, X } from "lucide-react";
import { fetchMap, type MapSample } from "../api/explore";
import { fetchForecast } from "../api/weather";
import { convertTemperature, describeWeather, type CurrentWeather, type Location, type TemperatureUnit } from "../weather";

type Layer = "temperature" | "rain" | "wind";

export function WeatherMap({ location, onSelect, unit }: { location: Location; onSelect: (place: Location) => void; unit: TemperatureUnit }) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const [viewport, setViewport] = useState({ lat: location.latitude, lon: location.longitude, span: 0.5 });
  const [samples, setSamples] = useState<MapSample[]>([]);
  const [layer, setLayer] = useState<Layer>("temperature");
  const [picked, setPicked] = useState<{ lat: number; lon: number } | null>(null);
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
    const update = () => {
      const center = instance.getCenter().wrap();
      const span = Math.max(0.05, Math.min(10, (instance.getBounds().getEast() - instance.getBounds().getWest()) / 4));
      setViewport({ lat: +center.lat.toFixed(3), lon: +center.lng.toFixed(3), span: +span.toFixed(3) });
    };
    instance.on("moveend", update);
    instance.on("click", (event: L.LeafletMouseEvent) => setPicked({ lat: event.latlng.lat, lon: event.latlng.wrap().lng }));
    update();
    return () => { instance.remove(); map.current = null; markers.current = null; };
    // The map is recentered separately when the selected place changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    map.current?.setView([location.latitude, location.longitude], 7);
    setPicked(null);
  }, [location.latitude, location.longitude]);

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
    marker.on("dragend", () => {
      const point = marker.getLatLng().wrap();
      setPicked({ lat: point.lat, lon: point.lng });
    });
    return () => { marker.remove(); };
  }, [picked]);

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
          <div><strong>Pinned location</strong><small>{picked.lat.toFixed(4)}°, {picked.lon.toFixed(4)}°</small></div>
          <button className="pin-clear" type="button" aria-label="Remove selected pin" onClick={() => setPicked(null)}><X size={17} /></button>
        </div>
        {previewStatus && <p role="status">{previewStatus} {previewStatus !== "Loading weather for this pin…" && <button className="explore-action" type="button" onClick={() => setPreviewRetry((n) => n + 1)}>Retry</button>}</p>}
        {preview && <div className="pin-preview-weather">
          <strong>{Math.round(convertTemperature(preview.temperature_2m, unit))}°{unit}</strong>
          <span>{describeWeather(preview.weather_code, preview.is_day === 1).name} · Feels like {Math.round(convertTemperature(preview.apparent_temperature, unit))}°{unit}</span>
        </div>}
        <button className="explore-action" type="button" onClick={() => onSelect({
          id: null, name: `Pinned location ${picked.lat.toFixed(2)}°, ${picked.lon.toFixed(2)}°`,
          latitude: picked.lat, longitude: picked.lon,
        })}>View full forecast</button>
      </div> : <div className="map-footer">Select a weather marker, click the map, or select its center to see a forecast.</div>}
    </div>
  );
}
