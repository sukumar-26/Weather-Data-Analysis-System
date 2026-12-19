import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { fetchForecast } from "../api/weather";
import { convertTemperature, convertWind, describeWeather, getWeek, placeLabel, readablePlaceName, type Forecast, type Location, type TemperatureUnit, type WindUnit } from "../weather";
import { LocationSearch } from "./LocationSearch";

type Result = { forecast?: Forecast; error?: string };
function same(a: Location, b: Location) {
  return Math.abs(a.latitude - b.latitude) < 0.0001 && Math.abs(a.longitude - b.longitude) < 0.0001;
}

export function CompareWeather({ location, unit, windUnit }: { location: Location; unit: TemperatureUnit; windUnit: WindUnit }) {
  const [places, setPlaces] = useState<Location[]>([location]);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => { setPlaces([location]); setMessage(""); }, [location]);
  useEffect(() => {
    const controller = new AbortController();
    setResults({});
    for (const place of places) {
      const key = `${place.latitude},${place.longitude}`;
      fetchForecast(place.latitude, place.longitude, controller.signal)
        .then((forecast) => { if (!controller.signal.aborted) setResults((previous) => ({ ...previous, [key]: { forecast } })); })
        .catch((error: unknown) => { if (!controller.signal.aborted) setResults((previous) => ({ ...previous, [key]: { error: error instanceof Error ? error.message : "Forecast unavailable." } })); });
    }
    return () => controller.abort();
  }, [places, retry]);
  function add(place: Location) {
    if (places.some((entry) => same(entry, place))) { setMessage("This place is already in the comparison."); return; }
    if (places.length >= 3) { setMessage("Compare up to three places at a time."); return; }
    setPlaces((previous) => [...previous, place]); setMessage("");
  }
  return <div className="explore-content compare-weather">
    <h3>Compare cities</h3><p>Compare current conditions and today’s outlook for up to three places.</p>
    {places.length < 3 && <div className="compare-search"><LocationSearch location={places[places.length - 1]} onSelect={add} shortcut={false} /></div>}
    {message && <p role="status">{message}</p>}
    <div className="compare-grid">{places.map((place) => {
      const key = `${place.latitude},${place.longitude}`;
      const result = results[key];
      const forecast = result?.forecast;
      const today = forecast ? getWeek(forecast)[0] : null;
      return <article className="insight-card compare-card" key={key}>
        <div className="compare-heading"><h4>{placeLabel(place)}</h4>
          {places.length > 1 && <button type="button" aria-label={`Remove ${readablePlaceName(place.name)} from comparison`} onClick={() => setPlaces((previous) => previous.filter((entry) => !same(entry, place)))}><X size={16} /></button>}
        </div>
        {!result ? <p role="status">Loading forecast…</p> : result.error ? <p role="status">{result.error} <button className="explore-action" onClick={() => setRetry((n) => n + 1)}>Retry</button></p>
          : forecast && <>
            <strong className="compare-temp">{Math.round(convertTemperature(forecast.current.temperature_2m, unit))}°{unit}</strong>
            <p>{describeWeather(forecast.current.weather_code, forecast.current.is_day === 1).name}</p>
            <dl><div><dt>Feels like</dt><dd>{Math.round(convertTemperature(forecast.current.apparent_temperature, unit))}°{unit}</dd></div>
              {today && <><div><dt>High / low</dt><dd>{Math.round(convertTemperature(today.high, unit))}° / {Math.round(convertTemperature(today.low, unit))}°</dd></div>
              <div><dt>Rain chance</dt><dd>{today.rainProbability}%</dd></div></>}
              <div><dt>Wind</dt><dd>{Math.round(convertWind(forecast.current.wind_speed_10m, windUnit))} {windUnit}</dd></div>
            </dl>
          </>}
      </article>;
    })}</div>
  </div>;
}
