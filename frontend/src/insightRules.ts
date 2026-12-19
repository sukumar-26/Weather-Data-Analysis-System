import { describeWeather, type Forecast } from "./weather";

export interface WeatherInsight {
  title: string;
  detail: string;
  level: "info" | "caution";
}

export function forecastInsights(forecast: Forecast): WeatherInsight[] {
  const current = forecast.current;
  const rain = Math.max(0, ...forecast.daily.precipitation_probability_max.slice(0, 2).map((v) => Number(v) || 0));
  const uv = Number(forecast.daily.uv_index_max[0]) || 0;
  const risks: WeatherInsight[] = [];
  if (current.weather_code >= 95) risks.push({ title: "Thunderstorm conditions", detail: "Forecast indicates a thunderstorm. Seek shelter indoors and check local warnings.", level: "caution" });
  if (current.apparent_temperature >= 38) risks.push({ title: "Heat exposure", detail: "Feels-like temperature is high. Limit strenuous outdoor activity and take cooling breaks.", level: "caution" });
  if (current.wind_speed_10m >= 50) risks.push({ title: "Strong wind", detail: "Avoid exposed areas and secure loose outdoor items.", level: "caution" });
  if (rain >= 70) risks.push({ title: "Rain likely", detail: "The highest daily rain chance over the next two days is " + rain + "%. Plan for wet conditions.", level: "caution" });
  if (uv >= 8) risks.push({ title: "Very high UV", detail: "Use shade, protective clothing and sunscreen during daylight.", level: "caution" });
  return risks;
}

export function recommendations(forecast: Forecast): WeatherInsight[] {
  const current = forecast.current;
  const rain = Number(forecast.daily.precipitation_probability_max[0]) || 0;
  const uv = Number(forecast.daily.uv_index_max[0]) || 0;
  return [
    { title: "What to wear", detail: current.apparent_temperature >= 28 ? "Choose light, breathable clothing." : current.apparent_temperature <= 10 ? "Wear warm layers and a wind resistant outer layer." : "A light layer should work well.", level: "info" },
    { title: "Getting around", detail: rain >= 50 ? "Carry an umbrella and allow extra travel time." : current.wind_speed_10m >= 35 ? "Expect gusty conditions and use care outdoors." : "Conditions look manageable for routine travel. Check local conditions before leaving.", level: "info" },
    { title: "Outdoor time", detail: current.weather_code >= 95 ? "Move outdoor plans indoors while thunderstorms are nearby." : uv >= 6 ? "Plan shade breaks and use sun protection." : rain >= 50 ? "Keep a flexible indoor option for outdoor plans." : `${describeWeather(current.weather_code, current.is_day === 1).name} makes for a reasonable outdoor window. Check conditions as they change.`, level: "info" },
  ];
}
