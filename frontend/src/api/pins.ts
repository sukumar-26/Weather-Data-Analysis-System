import { apiGet } from "./weather";

export interface NearbyPlace {
  name: string;
  country_code: string;
  region?: string | null;
  district?: string | null;
  distance_km: number;
}

export interface SharedPin {
  id: string;
  name: string;
  country_code: string | null;
  latitude: number;
  longitude: number;
  created_at: number;
}

export function findNearbyPlace(latitude: number, longitude: number, signal: AbortSignal) {
  return apiGet<NearbyPlace | null>(`/api/places/nearby?${new URLSearchParams({ latitude: String(latitude), longitude: String(longitude) })}`, signal);
}

export function getSharedPins(signal?: AbortSignal, query = "") {
  return apiGet<SharedPin[]>(`/api/pins?${new URLSearchParams({ q: query })}`, signal);
}

export async function publishPin(latitude: number, longitude: number, name: string): Promise<SharedPin & { delete_token: string }> {
  const response = await fetch("/api/pins", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ latitude, longitude, name: name.trim() || null }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not share this pin.");
  return data;
}

export async function removePin(id: string, token: string) {
  const response = await fetch(`/api/pins/${encodeURIComponent(id)}`, { method: "DELETE", headers: { "X-Pin-Token": token } });
  if (!response.ok) throw new Error("This pin could not be removed.");
}

export async function renamePin(id: string, token: string, name: string): Promise<SharedPin> {
  const response = await fetch(`/api/pins/${encodeURIComponent(id)}`, {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-Pin-Token": token },
    body: JSON.stringify({ name: name.trim() }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not rename this pin.");
  return data;
}
