import type { Forecast } from "./weather";

export interface Destination {
  id: string;
  name: string;
  state: string;
  category: string;
  latitude: number;
  longitude: number;
  season: string;
  description: string;
  activities: string[];
  source: string;
  image: string;
  credit: { title: string; artist: string; license: string; license_url: string; source: string };
}
export interface User { id: string; name: string; email: string; interests: string[] }
export interface Trip { id: string; title: string; start_date: string; end_date: string; destinations: string[]; notes: string }
export type TripInput = Omit<Trip, "id">;

export async function travelApi<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api" + path, {
    method, signal, credentials: "same-origin",
    headers: body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof data?.detail === "string" ? data.detail : "The request could not be completed. Please check the fields and retry.");
  return data as T;
}

export function travelRecommendation(forecast: Forecast | undefined): string {
  if (!forecast) return "Weather unavailable";
  const current = forecast.current;
  const rain = Number(forecast.daily.precipitation_probability_max[0]) || 0;
  if (current.weather_code >= 95) return "Thunderstorms · check local guidance";
  if (current.wind_speed_10m >= 50) return "Strong wind · check local guidance";
  if (rain >= 70) return "Rain likely · plan indoor options";
  if (current.apparent_temperature >= 38) return "Hot conditions · plan cooling breaks";
  return "Check the forecast for outdoor plans";
}

export function travelScore(forecast: Forecast | null | undefined, interested: boolean): number {
  if (!forecast) return interested ? 2 : 0;
  const current = forecast.current;
  const rain = Number(forecast.daily.precipitation_probability_max[0]) || 0;
  return 10 + (interested ? 2 : 0) - (current.weather_code >= 95 ? 8 : 0)
    - (current.wind_speed_10m >= 50 ? 5 : 0) - (rain >= 70 ? 3 : 0)
    - (current.apparent_temperature >= 38 ? 3 : 0);
}
