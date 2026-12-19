import { describeWeather } from "../weather";

interface WeatherIconProps {
  code: number;
  isDay?: boolean;
  size?: number;
  className?: string;
}

export function WeatherIcon({ code, isDay = true, size = 26, className = "" }: WeatherIconProps) {
  const condition = describeWeather(code, isDay);
  const Icon = condition.icon;
  return <Icon aria-hidden="true" className={`weather-icon weather-icon--${condition.tone} ${className}`} size={size} strokeWidth={1.65} />;
}
