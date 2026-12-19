import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";

export interface Location {
  id: number | null;
  name: string;
  admin1?: string | null;
  admin2?: string | null;
  country?: string | null;
  country_code?: string | null;
  latitude: number;
  longitude: number;
  timezone?: string | null;
  population?: number | null;
}

export interface CurrentWeather {
  time: string;
  temperature_2m: number;
  relative_humidity_2m: number;
  apparent_temperature: number;
  is_day: number;
  precipitation: number;
  weather_code: number;
  wind_speed_10m: number;
  wind_direction_10m: number;
  pressure_msl: number;
  cloud_cover: number;
}

export interface WeatherTimeline {
  time: string[];
  [key: string]: Array<string | number | null>;
}

export interface Forecast {
  latitude: number;
  longitude: number;
  timezone: string;
  timezone_abbreviation: string;
  elevation: number;
  current: CurrentWeather;
  current_units: Record<string, string>;
  hourly: WeatherTimeline;
  hourly_units: Record<string, string>;
  daily: WeatherTimeline;
  daily_units: Record<string, string>;
}

export type TemperatureUnit = "C" | "F";
export type WindUnit = "km/h" | "mph";

export interface Condition {
  name: string;
  icon: LucideIcon;
  tone: string;
}

export function describeWeather(code: number, isDay = true): Condition {
  if (code === 0) return { name: isDay ? "Clear sky" : "Clear night", icon: isDay ? Sun : Moon, tone: "sunny" };
  if (code === 1) return { name: "Mainly clear", icon: isDay ? CloudSun : CloudMoon, tone: "sunny" };
  if (code === 2) return { name: "Partly cloudy", icon: isDay ? CloudSun : CloudMoon, tone: "partly-cloudy" };
  if (code === 3) return { name: "Overcast", icon: Cloud, tone: "cloudy" };
  if (code === 45 || code === 48) return { name: code === 45 ? "Fog" : "Rime fog", icon: CloudFog, tone: "fog" };
  if (code >= 51 && code <= 57) return { name: code >= 56 ? "Freezing drizzle" : "Drizzle", icon: CloudDrizzle, tone: "rain" };
  if (code >= 61 && code <= 67) return { name: code >= 66 ? "Freezing rain" : "Rain", icon: CloudRain, tone: "rain" };
  if (code >= 71 && code <= 77) return { name: code === 77 ? "Snow grains" : "Snow", icon: CloudSnow, tone: "snow" };
  if (code >= 80 && code <= 82) return { name: "Rain showers", icon: CloudRain, tone: "rain" };
  if (code === 85 || code === 86) return { name: "Snow showers", icon: CloudSnow, tone: "snow" };
  if (code >= 95) return { name: code === 95 ? "Thunderstorm" : "Thunderstorm with hail", icon: CloudLightning, tone: "storm" };
  return { name: "Conditions unavailable", icon: Sun, tone: "sunny" };
}

export function convertTemperature(value: number, unit: TemperatureUnit): number {
  return unit === "F" ? (value * 9) / 5 + 32 : value;
}

export function convertWind(value: number, unit: WindUnit): number {
  return unit === "mph" ? value * 0.621371 : value;
}

export function cardinalDirection(degrees: number): string {
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return points[Math.round(((degrees % 360) + 360) % 360 / 45) % points.length];
}

// Remove accents from Latin letters for easier reading while keeping other scripts intact.
export function readablePlaceName(name: string): string {
  return name.normalize("NFD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1").normalize("NFC");
}

export function placeLabel(place: Location): string {
  return [place.name, place.admin1, place.country].filter((part): part is string => Boolean(part)).map(readablePlaceName).join(", ");
}

export function hourLabel(localDateTime: string): string {
  const hour = Number(localDateTime.slice(11, 13));
  const minute = localDateTime.slice(14, 16);
  const period = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}${minute === "00" ? "" : `:${minute}`} ${period}`;
}

export function dateLabel(localDate: string, style: "short" | "long" = "short"): string {
  const date = new Date(`${localDate.slice(0, 10)}T00:00:00Z`);
  if (style === "long") {
    return new Intl.DateTimeFormat("en", {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    }).format(date);
  }
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(date);
}

export function dayLabel(localDate: string, dayOffset: number): string {
  if (dayOffset === 0) return "Today";
  if (dayOffset === 1) return "Tomorrow";
  return new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" }).format(
    new Date(`${localDate.slice(0, 10)}T00:00:00Z`),
  );
}

export function getNextHours(forecast: Forecast, count = 24) {
  const { hourly, current } = forecast;
  const offset = hourly.time.findIndex((time) => time >= current.time.slice(0, 13));
  const start = offset < 0 ? 0 : offset;
  return hourly.time.slice(start, start + count).map((time, relativeIndex) => {
    const index = start + relativeIndex;
    return {
      time,
      label: hourLabel(time),
      temperature: hourly.temperature_2m[index] as number,
      feelsLike: hourly.apparent_temperature[index] as number,
      rainProbability: hourly.precipitation_probability[index] as number,
      precipitation: hourly.precipitation[index] as number,
      weatherCode: hourly.weather_code[index] as number,
      humidity: hourly.relative_humidity_2m[index] as number,
      windSpeed: hourly.wind_speed_10m[index] as number,
      visibility: hourly.visibility[index] as number,
      uvIndex: hourly.uv_index[index] as number,
    };
  });
}

export function getWeek(forecast: Forecast) {
  const { daily } = forecast;
  return daily.time.map((date, index) => ({
    date,
    day: dayLabel(date, index),
    weatherCode: daily.weather_code[index] as number,
    high: daily.temperature_2m_max[index] as number,
    low: daily.temperature_2m_min[index] as number,
    rainProbability: daily.precipitation_probability_max[index] as number,
    rainfall: daily.precipitation_sum[index] as number,
    windSpeed: daily.wind_speed_10m_max[index] as number,
    sunrise: daily.sunrise[index] as string,
    sunset: daily.sunset[index] as string,
    uvIndex: daily.uv_index_max[index] as number,
  }));
}

export function storageValue<T>(key: string, fallback: T): T {
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : (JSON.parse(value) as T);
  } catch {
    return fallback;
  }
}
