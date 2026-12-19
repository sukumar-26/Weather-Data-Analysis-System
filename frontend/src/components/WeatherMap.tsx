import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { fetchMap, type MapSample } from "../api/explore";
import type { Location } from "../weather";

type Layer = "temperature" | "rain" | "wind";

export function WeatherMap({ location, onSelect }: { location: Location; onSelect: (place: Location) => void }) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const [viewport, setViewport] = useState({ lat: location.latitude, lon: location.longitude, span: 0.5 });
  const [samples, setSamples] = useState<MapSample[]>([]);
  const [layer, setLayer] = useState<Layer>("temperature");
  const [picked, setPicked] = useState<{ lat: number; lon: number } | null>(null);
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
    setStatus("Loading map weather…");
    const timer = window.setTimeout(() => {
      fetchMap(viewport.lat, viewport.lon, viewport.span, controller.signal)
        .then((data) => { setSamples(data); setStatus(""); })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) { setSamples([]); setStatus(error instanceof Error ? error.message : "Map weather is unavailable."); }
        });
    }, 600);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [viewport]);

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

  return (
    <div className="explore-map">
      <div className="explore-toolbar">
        <div className="explore-switch" role="group" aria-label="Map weather layer">
          {(["temperature", "rain", "wind"] as const).map((item) => (
            <button type="button" key={item} aria-pressed={layer === item} onClick={() => setLayer(item)}>{item}</button>
          ))}
        </div>
        <span>Model samples · pan or zoom to explore</span>
      </div>
      <div ref={element} className="leaflet-weather-map" aria-label="Interactive weather map" />
      {status && <p role="status">{status}</p>}
      <div className="map-footer">
        <span>{picked ? `Selected ${picked.lat.toFixed(3)}°, ${picked.lon.toFixed(3)}°` : "Select a marker or click the map to view its forecast."}</span>
        {picked && <button className="explore-action" type="button" onClick={() => onSelect({
          id: null, name: `Map point ${picked.lat.toFixed(2)}°, ${picked.lon.toFixed(2)}°`,
          latitude: picked.lat, longitude: picked.lon,
        })}>View forecast</button>}
      </div>
    </div>
  );
}
