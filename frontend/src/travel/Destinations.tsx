import { useEffect, useState } from "react";
import { ArrowUpRight, Heart, MapPin } from "lucide-react";
import { fetchForecast } from "../api/weather";
import { describeWeather, type Forecast } from "../weather";
import { travelRecommendation, type Destination } from "../travel";

export function useDestinationWeather(places: Destination[]) {
  const [weather, setWeather] = useState<Record<string, Forecast | null>>({});
  useEffect(() => {
    const controller = new AbortController();
    for (const place of places) {
      fetchForecast(place.latitude, place.longitude, controller.signal)
        .then((value) => { if (!controller.signal.aborted) setWeather((previous) => ({ ...previous, [place.id]: value })); })
        .catch(() => { if (!controller.signal.aborted) setWeather((previous) => ({ ...previous, [place.id]: null })); });
    }
    return () => controller.abort();
  }, [places]);
  return weather;
}

export function PhotoCredit({ place }: { place: Destination }) {
  const artist = place.credit.artist.startsWith("No machine-readable author") ? "Wikimedia Commons" : place.credit.artist;
  return <span className="photo-credit"><a href={place.credit.source} target="_blank" rel="noreferrer" title={place.credit.title}>
    Photo: {artist}</a> · {place.credit.license_url
      ? <a href={place.credit.license_url} target="_blank" rel="noreferrer">{place.credit.license}</a> : place.credit.license}</span>;
}

export function DestinationCard({ place, forecast, saved, onOpen, onFavorite }: {
  place: Destination; forecast?: Forecast | null; saved?: boolean;
  onOpen: () => void; onFavorite?: () => void;
}) {
  return <article className="destination-card">
    <div className="destination-image">
      <button className="image-open" type="button" onClick={onOpen} aria-label={"Explore " + place.name}>
        <img src={place.image} alt={place.name} loading="lazy" />
      </button>
      <span className="category-chip">{place.category}</span>
      {onFavorite && <button className="heart-button" type="button" aria-label={(saved ? "Remove " : "Save ") + place.name} aria-pressed={saved} onClick={onFavorite}><Heart size={19} fill={saved ? "currentColor" : "none"} /></button>}
    </div>
    <div className="destination-copy">
      <span className="destination-region"><MapPin size={14} /> {place.state}, India</span>
      <button className="destination-title" type="button" onClick={onOpen}>{place.name} <ArrowUpRight size={17} /></button>
      {forecast && <p className="card-weather">{Math.round(forecast.current.temperature_2m)}°C · {describeWeather(forecast.current.weather_code, forecast.current.is_day === 1).name}</p>}
      <PhotoCredit place={place} />
    </div>
  </article>;
}

export function DestinationDetails({ place, forecast, saved, onBack, onFavorite, onTrip, onWeather }: {
  place: Destination; forecast?: Forecast | null; saved: boolean; onBack: () => void;
  onFavorite: () => void; onTrip: () => void; onWeather: () => void;
}) {
  return <main className="travel-main detail-page">
    <button className="travel-text-button" type="button" onClick={onBack}>← All destinations</button>
    <div className="detail-cover" style={{ backgroundImage: "linear-gradient(0deg, rgba(8,30,36,.8), transparent 75%), url('" + place.image + "')" }}>
      <div><span className="travel-kicker light"><MapPin size={15} /> {place.state}, India</span><h1>{place.name}</h1></div>
    </div>
    <PhotoCredit place={place} />
    <div className="detail-layout">
      <section className="detail-panel">
        <span className="travel-kicker">DESTINATION GUIDE</span>
        <h2>About this place</h2><p>{place.description}</p>
        <h3>Things to explore</h3><ul>{place.activities.map((activity) => <li key={activity}>{activity}</li>)}</ul>
        <p><strong>Suggested season</strong> · {place.season}. Check local conditions and access before travelling.</p>
        <a className="travel-link" href={place.source} target="_blank" rel="noreferrer">Read the tourism source <ArrowUpRight size={16} /></a>
      </section>
      <section className="detail-panel">
        <span className="travel-kicker">TRAVEL WEATHER</span>
        <h2>Conditions at this place</h2>
        {forecast ? <>
          <p className="detail-temperature">{Math.round(forecast.current.temperature_2m)}°C</p>
          <p>{describeWeather(forecast.current.weather_code, forecast.current.is_day === 1).name} · {travelRecommendation(forecast)}</p>
          <div className="detail-days">{forecast.daily.time.slice(0, 7).map((day, i) => <div key={day}>
            <span>{new Date(day + "T00:00:00Z").toLocaleDateString("en", { weekday: "short", timeZone: "UTC" })}</span>
            <strong>{Math.round(Number(forecast.daily.temperature_2m_max[i]))}° / {Math.round(Number(forecast.daily.temperature_2m_min[i]))}°</strong>
          </div>)}</div>
        </> : <p role="status">{forecast === null ? "Weather is temporarily unavailable." : "Loading live weather…"}</p>}
        <button className="travel-text-button" type="button" onClick={onWeather}>Open full weather dashboard →</button>
      </section>
    </div>
    <div className="detail-actions">
      <button className="travel-primary" type="button" onClick={onTrip}>Plan a trip</button>
      <button className="travel-secondary" type="button" onClick={onFavorite}><Heart size={17} fill={saved ? "currentColor" : "none"} /> {saved ? "Saved to favorites" : "Save destination"}</button>
      <a className="travel-secondary" href={"https://www.openstreetmap.org/?mlat=" + place.latitude + "&mlon=" + place.longitude + "#map=12/" + place.latitude + "/" + place.longitude} target="_blank" rel="noreferrer">View map <ArrowUpRight size={16} /></a>
    </div>
  </main>;
}
