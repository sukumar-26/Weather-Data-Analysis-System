import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Destination } from "../travel";

export function TravelMap({ places, onOpen }: { places: Destination[]; onOpen: (id: string) => void }) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const callback = useRef(onOpen);
  useEffect(() => { callback.current = onOpen; }, [onOpen]);
  useEffect(() => {
    if (!element.current) return;
    const instance = L.map(element.current).setView([17, 79], 5);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance);
    map.current = instance;
    return () => { instance.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const group = L.layerGroup().addTo(instance);
    function renderMarkers() {
      if (!instance) return;
      group.clearLayers();
      const clusters: Destination[][] = [];
      for (const place of places) {
        const point = instance.latLngToLayerPoint([place.latitude, place.longitude]);
        const cluster = clusters.find((items) => {
          const first = items[0];
          return point.distanceTo(instance.latLngToLayerPoint([first.latitude, first.longitude])) < 32;
        });
        if (cluster) cluster.push(place);
        else clusters.push([place]);
      }
      for (const cluster of clusters) {
        const place = cluster[0];
        if (cluster.length > 1) {
          const bounds = L.latLngBounds(cluster.map((item) => [item.latitude, item.longitude] as L.LatLngTuple));
          const center = bounds.getCenter();
          L.marker(center, { title: cluster.length + " destinations, zoom in",
            icon: L.divIcon({ className: "travel-map-cluster", html: "<span>" + cluster.length + "</span>", iconSize: [30, 30], iconAnchor: [15, 15] }),
          }).on("click", () => instance.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 })).addTo(group);
        } else {
          const label = document.createElement("span");
          label.textContent = place.name;
          L.marker([place.latitude, place.longitude], { title: place.name,
            icon: L.divIcon({ className: "travel-map-marker", html: "<span></span>", iconSize: [20, 20], iconAnchor: [10, 10] }),
          }).bindTooltip(label, { permanent: instance.getZoom() >= 9, direction: "top" })
            .on("click", () => callback.current(place.id)).addTo(group);
        }
      }
    }
    renderMarkers();
    instance.on("zoomend moveend", renderMarkers);
    return () => { instance.off("zoomend moveend", renderMarkers); group.remove(); };
  }, [places]);
  return <div><div className="travel-map" ref={element} aria-label="Map of travel destinations" />
    <p className="travel-result-count">Select a destination marker to open its guide. Select a numbered group to zoom in.</p></div>;
}
