import { describe, expect, it } from "vitest";
import { forecastInsights, recommendations } from "./insightRules";
import type { Forecast } from "./weather";

function forecast(overrides: Partial<Forecast["current"]> = {}): Forecast {
  return {
    current: { time: "2026-01-01T12:00", temperature_2m: 25, apparent_temperature: 25, is_day: 1,
      relative_humidity_2m: 60, precipitation: 0, weather_code: 0, wind_speed_10m: 10,
      wind_direction_10m: 90, pressure_msl: 1010, cloud_cover: 0, ...overrides },
    daily: { time: ["2026-01-01"], precipitation_probability_max: [10], uv_index_max: [2] },
    hourly: { time: [] }, current_units: {}, hourly_units: {}, daily_units: {},
    latitude: 0, longitude: 0, timezone: "UTC", timezone_abbreviation: "UTC", elevation: 0,
  };
}

describe("forecast guidance", () => {
  it("flags heat, wind and thunderstorms when thresholds are met", () => {
    const risks = forecastInsights(forecast({ apparent_temperature: 40, wind_speed_10m: 55, weather_code: 95 }));
    expect(risks.map((risk) => risk.title)).toEqual(["Thunderstorm conditions", "Heat exposure", "Strong wind"]);
  });
  it("provides practical suggestions for ordinary conditions", () => {
    expect(forecastInsights(forecast())).toHaveLength(0);
    expect(recommendations(forecast())).toHaveLength(3);
  });
});
