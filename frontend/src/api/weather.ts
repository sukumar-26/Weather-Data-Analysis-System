import type { Forecast, Location } from "../weather";

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { signal, headers: { Accept: "application/json" } });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("We couldn't reach the weather service. Check your connection and try again.");
  }

  if (!response.ok) {
    let message = "The weather service is taking a short break. Please try again.";
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // Keep the human-readable fallback if the response isn't JSON.
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export function searchLocations(query: string, signal?: AbortSignal): Promise<Location[]> {
  return apiGet<Location[]>(`/api/locations?q=${encodeURIComponent(query)}`, signal);
}

export function fetchForecast(latitude: number, longitude: number, signal?: AbortSignal, refresh = false): Promise<Forecast> {
  const params = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude) });
  if (refresh) params.set("refresh", "true");
  return apiGet<Forecast>(`/api/weather?${params.toString()}`, signal);
}
