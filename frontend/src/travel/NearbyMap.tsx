import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MapPoint, NearbyPlace } from "./nearby";

export function NearbyMap({ center, radius, places, selected, onPoint, onPlace }: {
  center: MapPoint; radius: number; places: NearbyPlace[]; selected: string | null;
  onPoint: (point: MapPoint) => void; onPlace: (place: NearbyPlace) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const clicked = useRef<{ lat: number; lon: number } | null>(null);
  const lastRadius = useRef(radius);
  const callbacks = useRef({ onPoint, onPlace });
  useEffect(() => { callbacks.current = { onPoint, onPlace }; }, [onPoint, onPlace]);
  useEffect(() => {
    if (!element.current) return;
    const instance = L.map(element.current).setView([center.latitude, center.longitude], 10);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance);
    instance.on("click", (event: L.LeafletMouseEvent) => {
      const point = event.latlng.wrap();
      clicked.current = { lat: point.lat, lon: point.lng };
      callbacks.current.onPoint({ name: "Selected map point", latitude: point.lat, longitude: point.lng });
    });
    map.current = instance;
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(element.current);
    return () => { observer.disconnect(); instance.remove(); map.current = null; };
    // The map is initialized once. Center changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const circle = L.circle([center.latitude, center.longitude], {
      radius: radius * 1000, color: "#147b76", weight: 1, fillColor: "#42b8a5", fillOpacity: .08, interactive: false,
    }).addTo(instance);
    const label = document.createElement("span");
    label.textContent = center.name + " · " + center.latitude.toFixed(4) + ", " + center.longitude.toFixed(4);
    const pin = L.marker([center.latitude, center.longitude], {
      title: center.name, interactive: false,
      icon: L.divIcon({ className: "nearby-center-pin", html: "<span></span>", iconSize: [22, 22], iconAnchor: [11, 11] }),
    }).bindTooltip(label, { permanent: true, direction: "top", offset: [0, -10] }).addTo(instance);
    const sameClick = clicked.current?.lat === center.latitude && clicked.current?.lon === center.longitude;
    if (!sameClick || lastRadius.current !== radius) {
      clicked.current = null;
      instance.fitBounds(circle.getBounds(), { padding: [20, 20], maxZoom: 14 });
    }
    lastRadius.current = radius;
    return () => { circle.remove(); pin.remove(); };
  }, [center, radius]);
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const group = L.layerGroup().addTo(instance);
    function render() {
      if (!instance) return;
      group.clearLayers();
      const clusters: NearbyPlace[][] = [];
      for (const place of places) {
        if (place.id === selected) { clusters.push([place]); continue; }
        const point = instance.latLngToLayerPoint([place.latitude, place.longitude]);
        const cluster = clusters.find((items) => items[0].id !== selected && items.every((item) =>
          point.distanceTo(instance.latLngToLayerPoint([item.latitude, item.longitude])) < 28));
        if (cluster) cluster.push(place);
        else clusters.push([place]);
      }
      for (const cluster of clusters) {
        const place = cluster[0];
        if (cluster.length > 1) {
          const bounds = L.latLngBounds(cluster.map((p) => [p.latitude, p.longitude] as L.LatLngTuple));
          L.marker(bounds.getCenter(), {
            title: cluster.length + " attractions",
            icon: L.divIcon({ className: "nearby-cluster", html: "<span>" + cluster.length + "</span>", iconSize: [32, 32], iconAnchor: [16, 16] }),
          }).on("click", () => {
            if (instance.getZoom() >= 17) callbacks.current.onPlace(cluster[0]);
            else instance.fitBounds(bounds, { padding: [40, 40], maxZoom: Math.min(18, instance.getZoom() + 3) });
          }).addTo(group);
        } else {
          const label = document.createElement("span");
          label.textContent = place.name;
          L.marker([place.latitude, place.longitude], {
            title: place.name, zIndexOffset: selected === place.id ? 500 : 0,
            icon: L.divIcon({ className: "nearby-pin" + (selected === place.id ? " selected" : ""), html: "<span></span>", iconSize: [20, 20], iconAnchor: [10, 10] }),
          }).bindTooltip(label, { permanent: selected === place.id, direction: "top" })
            .on("click", () => callbacks.current.onPlace(place)).addTo(group);
        }
      }
    }
    render();
    instance.on("zoomend moveend", render);
    return () => { instance.off("zoomend moveend", render); group.remove(); };
  }, [places, selected]);
  return <div className="nearby-map" ref={element} aria-label="Interactive map. Select a point to search nearby attractions." />;
}
