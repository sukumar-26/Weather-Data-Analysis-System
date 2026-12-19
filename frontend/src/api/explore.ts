import { apiGet } from "./weather";

export interface MapSample {
  latitude: number;
  longitude: number;
  time: string;
  temperature_2m: number | null;
  precipitation: number | null;
  wind_speed_10m: number | null;
  weather_code: number | null;
}

export interface History {
  start: string;
  end: string;
  timezone: string;
  daily: {
    time: string[];
    temperature_2m_mean: Array<number | null>;
    temperature_2m_max: Array<number | null>;
    temperature_2m_min: Array<number | null>;
    precipitation_sum: Array<number | null>;
    wind_speed_10m_max: Array<number | null>;
  };
}

export interface OfficialAlert {
  id: string;
  event: string;
  severity: string;
  headline: string;
  description: string;
  instruction: string | null;
  expires: string | null;
  url: string | null;
}

function coordinates(latitude: number, longitude: number) {
  return new URLSearchParams({ latitude: String(latitude), longitude: String(longitude) });
}

export function fetchMap(latitude: number, longitude: number, span: number, signal: AbortSignal) {
  const params = coordinates(latitude, longitude);
  params.set("span", String(span));
  return apiGet<MapSample[]>(`/api/map?${params}`, signal);
}

export function fetchHistory(latitude: number, longitude: number, days: number, signal: AbortSignal) {
  const params = coordinates(latitude, longitude);
  params.set("days", String(days));
  return apiGet<History>(`/api/history?${params}`, signal);
}

export function fetchAlerts(latitude: number, longitude: number, signal: AbortSignal) {
  return apiGet<OfficialAlert[]>(`/api/alerts?${coordinates(latitude, longitude)}`, signal);
}
