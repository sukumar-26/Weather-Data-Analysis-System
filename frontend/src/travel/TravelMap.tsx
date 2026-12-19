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
    if (!map.current) return;
    const group = L.layerGroup().addTo(map.current);
    for (const place of places) {
      const label = document.createElement("span");
      label.textContent = place.name;
      L.marker([place.latitude, place.longitude], { title: place.name,
        icon: L.divIcon({ className: "travel-map-marker", html: "<span></span>", iconSize: [20, 20], iconAnchor: [10, 10] }),
      }).bindTooltip(label, { permanent: true, direction: "top" })
        .on("click", () => callback.current(place.id)).addTo(group);
    }
    return () => { group.remove(); };
  }, [places]);
  return <div className="travel-map" ref={element} aria-label="Map of travel destinations" />;
}
