import { describe, expect, it } from "vitest";
import {
  cardinalDirection,
  convertTemperature,
  convertWind,
  dateLabel,
  dayLabel,
  describeWeather,
  hourLabel,
  placeLabel,
  readablePlaceName,
  type Forecast,
  getNextHours,
  getWeek,
} from "./weather";

function sampleForecast(): Forecast {
  const hours = Array.from({ length: 30 }, (_, index) => {
    const hour = String(index).padStart(2, "0");
    return `2026-12-19T${hour}:00`;
  });
  const dates = Array.from({ length: 7 }, (_, index) => `2026-12-${String(19 + index).padStart(2, "0")}`);
  return {
    latitude: 51.5, longitude: -0.12, timezone: "Europe/London", timezone_abbreviation: "GMT", elevation: 25,
    current: { time: hours[12], temperature_2m: 8, relative_humidity_2m: 75, apparent_temperature: 6, is_day: 1, precipitation: 0, weather_code: 2, wind_speed_10m: 12, wind_direction_10m: 270, pressure_msl: 1013, cloud_cover: 45 },
    current_units: {}, hourly_units: {}, daily_units: {},
    hourly: {
      time: hours,
      temperature_2m: hours.map((_, i) => i), apparent_temperature: hours.map((_, i) => i - 1),
      precipitation_probability: hours.map(() => 15), precipitation: hours.map(() => 0),
      weather_code: hours.map(() => 2), relative_humidity_2m: hours.map(() => 70),
      wind_speed_10m: hours.map(() => 10), visibility: hours.map(() => 10000), uv_index: hours.map(() => 1),
    },
    daily: {
      time: dates, weather_code: dates.map(() => 2), temperature_2m_max: dates.map(() => 12),
      temperature_2m_min: dates.map(() => 5), precipitation_probability_max: dates.map(() => 20),
      precipitation_sum: dates.map(() => 0.2), wind_speed_10m_max: dates.map(() => 20),
      sunrise: dates.map((date) => `${date}T07:30`), sunset: dates.map((date) => `${date}T16:00`), uv_index_max: dates.map(() => 2),
    },
  };
}

describe("weather presentation helpers", () => {
  it("makes Latin place names easier to read while preserving other scripts", () => {
    expect(readablePlaceName("Kākināda")).toBe("Kakinada");
    expect(readablePlaceName("São Paulo")).toBe("Sao Paulo");
    expect(readablePlaceName("కాకినాడ")).toBe("కాకినాడ");
  });
  it("maps representative WMO codes to useful labels", () => {
    expect(describeWeather(0).name).toBe("Clear sky");
    expect(describeWeather(45).name).toBe("Fog");
    expect(describeWeather(61).name).toBe("Rain");
    expect(describeWeather(95).name).toBe("Thunderstorm");
    expect(describeWeather(0, false).name).toBe("Clear night");
  });

  it("converts displayed units and wraps compass angles", () => {
    expect(convertTemperature(0, "F")).toBe(32);
    expect(convertTemperature(10, "C")).toBe(10);
    expect(convertWind(10, "mph")).toBeCloseTo(6.2137);
    expect(cardinalDirection(270)).toBe("W");
    expect(cardinalDirection(360)).toBe("N");
  });

  it("formats city-local date and time strings without browser timezone shifts", () => {
    expect(hourLabel("2026-12-19T00:00")).toBe("12 AM");
    expect(hourLabel("2026-12-19T13:30")).toBe("1:30 PM");
    expect(dateLabel("2026-12-19")).toBe("Dec 19");
    expect(dayLabel("2026-12-20", 1)).toBe("Tomorrow");
    expect(placeLabel({ id: 1, name: "London", admin1: "England", country: "United Kingdom", latitude: 51.5, longitude: -0.1 })).toBe("London, England, United Kingdom");
  });

  it("starts hourly outlook at the current local hour and builds the weekly forecast", () => {
    const forecast = sampleForecast();
    const hours = getNextHours(forecast, 3);
    expect(hours).toHaveLength(3);
    expect(hours[0].time).toBe("2026-12-19T12:00");
    expect(hours[0].temperature).toBe(12);
    expect(getWeek(forecast)).toHaveLength(7);
    expect(getWeek(forecast)[0]).toMatchObject({ day: "Today", high: 12, low: 5, sunrise: "2026-12-19T07:30" });
  });
});
