import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ArrowUpRightFromSquare,
  Clock3,
  CloudSun,
  Droplets,
  Eye,
  Gauge,
  LoaderCircle,
  MapPin,
  Navigation,
  RefreshCw,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
} from "lucide-react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchForecast } from "./api/weather";
import { LocationSearch } from "./components/LocationSearch";
import { WeatherIcon } from "./components/WeatherIcon";
import { ExploreWeather } from "./components/ExploreWeather";
import { PlaceTools } from "./components/PlaceTools";
import {
  cardinalDirection,
  convertTemperature,
  convertWind,
  dateLabel,
  describeWeather,
  getNextHours,
  getWeek,
  hourLabel,
  readablePlaceName,
  storageValue,
  type Forecast,
  type Location,
  type TemperatureUnit,
  type WindUnit,
} from "./weather";
import "./styles.css";

const DEFAULT_LOCATION: Location = {
  id: 6697831,
  name: "Visakhapatnam",
  admin1: "Andhra Pradesh",
  country: "India",
  country_code: "IN",
  latitude: 17.68009,
  longitude: 83.20161,
  timezone: "Asia/Kolkata",
};

function initialLocation(): Location {
  const saved = storageValue<Partial<Location> | null>("skycast.location", null);
  return saved && typeof saved.name === "string" && typeof saved.latitude === "number" && typeof saved.longitude === "number" && Math.abs(saved.latitude) <= 90 && Math.abs(saved.longitude) <= 180
    ? { ...saved, id: saved.id ?? null, name: saved.name, latitude: saved.latitude, longitude: saved.longitude }
    : DEFAULT_LOCATION;
}

function initialUnit<T extends string>(key: string, fallback: T, valid: readonly T[]): T {
  const saved = storageValue<T>(key, fallback);
  return valid.includes(saved) ? saved : fallback;
}

function temperature(value: number, unit: TemperatureUnit, digits = 0): string {
  return `${convertTemperature(value, unit).toFixed(digits)}°`;
}

function windSpeed(value: number, unit: WindUnit): string {
  return `${convertWind(value, unit).toFixed(0)} ${unit}`;
}

function PressureIcon() {
  return <Gauge aria-hidden="true" size={21} strokeWidth={1.7} />;
}

function UnitToggle<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="unit-toggle" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          aria-pressed={value === option}
          className={value === option ? "unit-option unit-option--selected" : "unit-option"}
          key={option}
          onClick={() => onChange(option)}
          type="button"
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function MetricCard({
  icon,
  label,
  value,
  note,
  color,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  note: string;
  color: string;
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon metric-icon--${color}`}>{icon}</div>
      <div className="metric-content">
        <span className="metric-label">{label}</span>
        <strong className="metric-value">{value}</strong>
        <span className="metric-note">{note}</span>
      </div>
    </article>
  );
}

function LoadingDashboard() {
  return (
    <div className="dashboard-loading" role="status" aria-label="Loading the forecast">
      <div className="hero-skeleton skeleton" />
      <div className="metric-skeletons">
        {Array.from({ length: 4 }, (_, index) => <div className="metric-skeleton skeleton" key={index} />)}
      </div>
      <div className="panel-skeleton skeleton" />
      <span className="loading-caption"><LoaderCircle className="spin" size={17} /> Gathering the latest forecast…</span>
    </div>
  );
}

export default function App() {
  const [location, setLocation] = useState<Location>(initialLocation);
  const [temperatureUnit, setTemperatureUnit] = useState<TemperatureUnit>(() => initialUnit("skycast.temperature", "C", ["C", "F"]));
  const [windUnit, setWindUnit] = useState<WindUnit>(() => initialUnit("skycast.wind", "km/h", ["km/h", "mph"]));
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLoading(!forecast);
    setRefreshing(Boolean(forecast));
    setError("");

    fetchForecast(location.latitude, location.longitude, controller.signal, refreshKey > 0)
      .then((result) => {
        if (!cancelled) setForecast(result);
      })
      .catch((reason: unknown) => {
        if (!cancelled && !(reason instanceof DOMException && reason.name === "AbortError")) {
          setError(reason instanceof Error ? reason.message : "The forecast couldn't load. Please try again.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
    // refreshKey explicitly bypasses the 15-minute API cache on user request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.latitude, location.longitude, refreshKey]);

  useEffect(() => {
    localStorage.setItem("skycast.location", JSON.stringify(location));
  }, [location]);

  useEffect(() => {
    localStorage.setItem("skycast.temperature", JSON.stringify(temperatureUnit));
  }, [temperatureUnit]);

  useEffect(() => {
    localStorage.setItem("skycast.wind", JSON.stringify(windUnit));
  }, [windUnit]);

  useEffect(() => {
    document.title = `${readablePlaceName(location.name)} Weather — SkyCast`;
  }, [location.name]);

  const selectLocation = useCallback((place: Location) => {
    if (place.latitude === location.latitude && place.longitude === location.longitude) return;
    setLocation(place);
    setForecast(null);
  }, [location.latitude, location.longitude]);

  const selectMapPoint = useCallback((place: Location) => {
    selectLocation(place);
    document.getElementById("today")?.scrollIntoView({ behavior: "smooth" });
  }, [selectLocation]);

  const hours = useMemo(() => forecast ? getNextHours(forecast) : [], [forecast]);
  const week = useMemo(() => forecast ? getWeek(forecast) : [], [forecast]);

  const refresh = () => setRefreshKey((key) => key + 1);

  const current = forecast?.current;
  const condition = current ? describeWeather(current.weather_code, current.is_day === 1) : null;
  const maximumRainChance = hours.reduce((highest, hour) => Math.max(highest, hour.rainProbability ?? 0), 0);
  const today = week[0];
  const currentVisibility = hours[0]?.visibility;
  const uvIndex = today?.uvIndex ?? 0;

  return (
    <div className="app-frame">
      <div aria-hidden="true" className="background-wash background-wash--one" />
      <div aria-hidden="true" className="background-wash background-wash--two" />

      <header className="topbar">
        <a aria-label="SkyCast home" className="brand" href="/">
          <span className="brand-mark"><CloudSun aria-hidden="true" size={23} strokeWidth={1.8} /></span>
          <span className="brand-word">sky<span>cast</span></span>
        </a>

        <div className="brand-separator" />
        <p className="header-caption">A little closer to the sky</p>

        <nav aria-label="Main" className="header-nav">
          <a className="nav-link nav-link--active" href="#today">Today</a>
          <a className="nav-link" href="#hourly">Hourly</a>
          <a className="nav-link" href="#week">7-day</a>
          <a className="nav-link" href="#explore">Explore</a>
        </nav>

        <div className="header-actions">
          <LocationSearch location={location} onSelect={selectLocation} />
          <div className="unit-pickers">
            <UnitToggle label="Temperature units" options={["C", "F"] as const} value={temperatureUnit} onChange={setTemperatureUnit} />
            <UnitToggle label="Wind speed units" options={["km/h", "mph"] as const} value={windUnit} onChange={setWindUnit} />
          </div>
          <button
            aria-label={refreshing ? "Updating the forecast" : "Refresh the forecast"}
            className="icon-button refresh-button"
            disabled={refreshing}
            onClick={refresh}
            title="Refresh forecast"
            type="button"
          >
            <RefreshCw aria-hidden="true" className={refreshing ? "spin" : ""} size={18} />
          </button>
        </div>
      </header>

      <main className="page-main">
        <section className="page-heading" id="today">
          <div>
            <div className="eyebrow"><span className="status-dot" /> YOUR WEATHER, AT A GLANCE</div>
            <h1>Today’s sky, <span>beautifully clear.</span></h1>
            <p className="heading-subtitle">Real-time conditions and a little look at what’s ahead.</p>
          </div>
          <div className="local-clock">
            <Clock3 aria-hidden="true" size={16} />
            <span>{current ? `${dateLabel(current.time, "long")} · ${hourLabel(current.time)}` : "Local forecast"}</span>
          </div>
        </section>

        <PlaceTools location={location} onSelect={selectLocation} />

        {error && (
          <div className="error-banner" role="alert">
            <span><strong>Couldn’t update the forecast.</strong> {error}</span>
            <button className="error-retry" type="button" onClick={refresh}>Try again <ArrowUpRight size={15} /></button>
          </div>
        )}

        {loading && <LoadingDashboard />}

        {!loading && forecast && current && condition && today && (
          <>
            <section className={`weather-hero weather-hero--${condition.tone}${current.is_day ? "" : " weather-hero--night"}`} aria-label={`Current weather in ${readablePlaceName(location.name)}`}>
              <div className="hero-decoration hero-decoration--large" />
              <div className="hero-decoration hero-decoration--small" />
              <div className="hero-orbit hero-orbit--one" />
              <div className="hero-orbit hero-orbit--two" />

              <div className="hero-information">
                <div className="hero-overline"><span className="live-indicator" /> CURRENTLY IN</div>
                <h2 className="hero-city" title={location.name}><MapPin aria-hidden="true" size={23} /> {readablePlaceName(location.name)}</h2>
                <p className="hero-region">{[location.admin1, location.country].filter((part): part is string => Boolean(part)).map(readablePlaceName).join(", ")}</p>

                <div className="hero-temperature-line">
                  <strong className="hero-temperature">{temperature(current.temperature_2m, temperatureUnit)}</strong>
                  <div className="hero-condition-copy">
                    <span>{condition.name}</span>
                    <small>Feels like {temperature(current.apparent_temperature, temperatureUnit)}</small>
                  </div>
                </div>

                <div className="hero-range">
                  <span><ArrowUp aria-hidden="true" size={15} /> {temperature(today.high, temperatureUnit)}</span>
                  <span className="range-divider" />
                  <span><ArrowDown aria-hidden="true" size={15} /> {temperature(today.low, temperatureUnit)}</span>
                  <span className="range-caption">TODAY’S HIGH &amp; LOW</span>
                </div>
              </div>

              <div className="hero-sky-art" aria-hidden="true">
                <div className="sky-glow" />
                <WeatherIcon code={current.weather_code} isDay={current.is_day === 1} size={138} className="hero-weather-icon" />
                <span className="art-spark art-spark--one">✦</span>
                <span className="art-spark art-spark--two">✧</span>
              </div>

              <div className="hero-footnote">
                <span><MapPin aria-hidden="true" size={13} /> {forecast.timezone.replaceAll("_", " ")}</span>
                <span>Local time &amp; forecast</span>
              </div>

              <div className="hero-rain-chip">
                <span className="rain-chip-icon"><Droplets aria-hidden="true" size={16} /></span>
                <span><small>CURRENT PRECIPITATION</small><strong>{(current.precipitation ?? 0).toFixed(1)} <i>mm</i></strong></span>
                <span className="rain-chip-divider" />
                <span><small>NEXT 24 HOURS</small><strong>{Math.round(maximumRainChance)}<i>% chance</i></strong></span>
              </div>
            </section>

            <section aria-label="Current conditions" className="metrics-grid">
              <MetricCard
                color="coral"
                icon={<Thermometer size={21} />}
                label="FEELS LIKE"
                value={temperature(current.apparent_temperature, temperatureUnit, 1)}
                note={current.apparent_temperature > current.temperature_2m + 2 ? "Warmer than it looks" : "Just about what it feels"}
              />
              <MetricCard
                color="blue"
                icon={<Droplets size={21} />}
                label="HUMIDITY"
                value={`${Math.round(current.relative_humidity_2m)}%`}
                note="Relative humidity"
              />
              <MetricCard
                color="green"
                icon={<Wind size={21} />}
                label="WIND"
                value={windSpeed(current.wind_speed_10m, windUnit)}
                note={`${cardinalDirection(current.wind_direction_10m)} · ${Math.round(current.wind_direction_10m)}° direction`}
              />
              <MetricCard
                color="violet"
                icon={<PressureIcon />}
                label="AIR PRESSURE"
                value={`${Math.round(current.pressure_msl)} hPa`}
                note="Mean sea level pressure"
              />
            </section>

            <section className="forecast-layout">
              <div className="panel hourly-panel" id="hourly">
                <div className="panel-heading">
                  <div>
                    <div className="eyebrow">PLAN YOUR DAY</div>
                    <h2>The next 24 hours</h2>
                    <p>Temperatures and the chance of rain, hour by hour.</p>
                  </div>
                  <div className="chart-legend" aria-label="Chart legend">
                    <span><i className="legend-dot legend-dot--temperature" /> Temperature</span>
                    <span><i className="legend-dot legend-dot--rain" /> Rain chance</span>
                  </div>
                </div>

                <div aria-label="Hourly temperature and rain probability chart" className="hourly-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={hours} margin={{ top: 12, right: 3, bottom: 0, left: -18 }}>
                      <defs>
                        <linearGradient id="temperature-fill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#3c8878" stopOpacity={0.17} />
                          <stop offset="92%" stopColor="#3c8878" stopOpacity={0.015} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="#e9eeea" strokeDasharray="3 5" />
                      <XAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "#929b95", fontSize: 11, fontFamily: "DM Sans" }}
                        dataKey="label"
                        interval={3}
                        dy={13}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        domain={["dataMin - 3", "dataMax + 4"]}
                        tick={{ fill: "#929b95", fontSize: 11, fontFamily: "DM Sans" }}
                        tickFormatter={(value: number) => `${Math.round(convertTemperature(value, temperatureUnit))}°`}
                        width={43}
                      />
                      <YAxis yAxisId="rain" orientation="right" domain={[0, 100]} hide />
                      <Tooltip
                        cursor={{ stroke: "#ccd9d3", strokeDasharray: "3 4" }}
                        contentStyle={{ borderRadius: 14, border: "1px solid #e6ece6", boxShadow: "0 8px 24px #18372b15", fontFamily: "DM Sans", fontSize: 12 }}
                        labelStyle={{ fontWeight: 700, color: "#23332d", paddingBottom: 4 }}
                        labelFormatter={(_label, items) => items?.[0]?.payload?.time ? hourLabel(items[0].payload.time) : ""}
                        formatter={(value, name) => name === "temperature"
                          ? [`${temperature(Number(value), temperatureUnit, 1)}`, "Temperature"]
                          : [`${Number(value)}%`, "Chance of rain"]}
                      />
                      <Bar dataKey="rainProbability" yAxisId="rain" fill="#88b5d8" fillOpacity={0.3} barSize={11} radius={[5, 5, 0, 0]} />
                      <Area type="monotone" dataKey="temperature" stroke="#388275" strokeWidth={2.7} fill="url(#temperature-fill)" activeDot={{ r: 5, strokeWidth: 3, stroke: "#fff" }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                <div aria-label="Hourly forecast" className="hourly-strip">
                  {hours.filter((_hour, index) => index % 3 === 0).slice(0, 8).map((hour, index) => (
                    <div className="hourly-item" key={hour.time}>
                      <span className="hourly-time">{index === 0 ? "Now" : hourLabel(hour.time)}</span>
                      <WeatherIcon code={hour.weatherCode} size={21} />
                      <strong>{temperature(hour.temperature, temperatureUnit)}</strong>
                      <span className="hourly-rain"><Droplets aria-hidden="true" size={12} /> {Math.round(hour.rainProbability)}%</span>
                    </div>
                  ))}
                </div>
              </div>

              <aside className="panel week-panel" id="week">
                <div className="panel-heading week-heading">
                  <div>
                    <div className="eyebrow">AHEAD OF THE WEATHER</div>
                    <h2>7-day outlook</h2>
                    <p>The rhythm of the week.</p>
                  </div>
                  <span aria-hidden="true" className="week-sparkle">✳</span>
                </div>
                <div className="week-list" aria-label="Seven-day forecast">
                  {week.map((day, index) => {
                    const dayCondition = describeWeather(day.weatherCode);
                    return (
                      <div className={`week-row${index === 0 ? " week-row--today" : ""}`} key={day.date}>
                        <span className="week-day">{day.day}</span>
                        <WeatherIcon code={day.weatherCode} size={22} />
                        <span className="week-rain"><Droplets aria-hidden="true" size={12} /> {Math.round(day.rainProbability)}%</span>
                        <span className="week-range">
                          <strong>{temperature(day.high, temperatureUnit)}</strong>
                          <i className="week-range-bar"><i style={{ width: `${Math.max(22, Math.min(100, (day.high - day.low + 10) * 5))}%` }} /></i>
                          <span>{temperature(day.low, temperatureUnit)}</span>
                        </span>
                        <span className="sr-only">{dayCondition.name}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="week-footnote"><Clock3 size={14} /> Daily outlook · {forecast.timezone.replaceAll("_", " ")}</div>
              </aside>
            </section>

            <section className="details-section">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">THE LITTLE DETAILS</div>
                  <h2>More than just the temperature</h2>
                </div>
                <span className="details-asof">As of {hourLabel(current.time)} local time</span>
              </div>

              <div className="details-grid">
                <article className="detail-card sunlight-card">
                  <div className="detail-topline"><span className="detail-icon detail-icon--sun"><Sunrise size={20} /></span><span className="detail-kicker">DAYLIGHT</span></div>
                  <h3>The sun’s schedule</h3>
                  <p>Golden hour has a time and a place.</p>
                  <div className="sun-path" aria-hidden="true"><span className="sun-path-arc" /><span className="sun-path-orb"><Sun size={16} /></span><span className="sun-path-horizon" /></div>
                  <div className="sun-times">
                    <div><span><Sunrise size={14} /> Sunrise</span><strong>{hourLabel(today.sunrise)}</strong></div>
                    <div><span><Sunset size={14} /> Sunset</span><strong>{hourLabel(today.sunset)}</strong></div>
                  </div>
                </article>

                <article className="detail-card uv-card">
                  <div className="detail-topline"><span className="detail-icon detail-icon--uv"><Sun size={20} /></span><span className="detail-kicker">TODAY’S PEAK</span></div>
                  <h3>UV index</h3>
                  <p>{uvIndex < 3 ? "A lovely day to get outside." : uvIndex < 6 ? "A little sun protection goes a long way." : "Find some shade during the brightest hours."}</p>
                  <div className="uv-value"><strong>{uvIndex.toFixed(1)}</strong><span>{uvIndex < 3 ? "Low" : uvIndex < 6 ? "Moderate" : uvIndex < 8 ? "High" : "Very high"}</span></div>
                  <div aria-label={`UV index ${uvIndex.toFixed(1)} out of 11`} className="uv-scale" role="meter" aria-valuemin={0} aria-valuemax={11} aria-valuenow={uvIndex}>
                    <span style={{ width: `${Math.min(100, (uvIndex / 11) * 100)}%` }} />
                  </div>
                  <div className="uv-scale-labels"><span>0</span><span>Moderate</span><span>11+</span></div>
                </article>

                <article className="detail-card breeze-card">
                  <div className="detail-topline"><span className="detail-icon detail-icon--wind"><Wind size={20} /></span><span className="detail-kicker">WIND &amp; AIR</span></div>
                  <h3>A softer kind of breeze</h3>
                  <p>From {cardinalDirection(current.wind_direction_10m)} · {Math.round(current.wind_direction_10m)}°</p>
                  <div className="breeze-visual">
                    <div className="breeze-compass"><span>N</span><Navigation aria-hidden="true" size={43} style={{ transform: `rotate(${current.wind_direction_10m}deg)` }} /><span>S</span></div>
                    <div className="breeze-speed"><strong>{convertWind(current.wind_speed_10m, windUnit).toFixed(1)}</strong><span>{windUnit}</span></div>
                  </div>
                  <div className="detail-chips">
                    {currentVisibility != null && <span><Eye size={14} /> {(currentVisibility / 1000).toFixed(1)} km visibility</span>}
                    <span><Gauge size={14} /> {Math.round(current.pressure_msl)} hPa</span>
                  </div>
                </article>
              </div>
            </section>

            <ExploreWeather location={location} forecast={forecast} unit={temperatureUnit} windUnit={windUnit} onSelect={selectMapPoint} />

            <footer className="site-footer">
              <a aria-label="SkyCast home" className="footer-brand" href="/">
                <span className="brand-mark brand-mark--small"><CloudSun aria-hidden="true" size={19} /></span> sky<span>cast</span>
              </a>
              <p>Forecasts for curious minds and open windows.</p>
              <a className="attribution-link" href="https://open-meteo.com/" target="_blank" rel="noreferrer">
                Weather data by Open-Meteo <ArrowUpRightFromSquare aria-hidden="true" size={13} />
              </a>
            </footer>
            <p className="license-note">Forecasts are weather-model estimates, not street-level sensor readings. Weather data licensed under CC BY 4.0.</p>
          </>
        )}

        {!loading && !forecast && error && (
          <section className="empty-weather">
            <div className="empty-icon"><CloudSun size={46} /></div>
            <h2>Let’s find a little sunshine.</h2>
            <p>We couldn’t load the forecast just now. Your place is saved — try again in a moment.</p>
            <button className="primary-button" onClick={refresh} type="button"><RefreshCw size={16} /> Try again</button>
          </section>
        )}
      </main>

      <div className="build-note"><CloudSun aria-hidden="true" size={15} /> Made for a brighter forecast</div>
    </div>
  );
}
