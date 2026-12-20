import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, CloudSun, Compass, Heart, LogIn, LogOut, Map, MapPin, Search, UserRound } from "lucide-react";
import { travelApi, travelScore, type Destination, type Trip, type User } from "../travel";
import { AuthDialog } from "./AuthDialog";
import { DestinationCard, DestinationDetails, PhotoCredit, useDestinationWeather } from "./Destinations";
import { ProfileView, TripEditor, TripsView } from "./TripViews";
import { NearbyExplorer } from "./NearbyExplorer";
import type { MapPoint } from "./nearby";

const WeatherDashboard = lazy(() => import("../App"));
const TravelMap = lazy(() => import("./TravelMap").then((module) => ({ default: module.TravelMap })));
const EMPTY: Destination[] = [];
const categories = ["All", "Hills", "Nature", "Beach", "Wildlife"];
const route = () => {
  const hash = window.location.hash.slice(1) || "weather";
  return ["home", "today", "hourly", "week", "explore"].includes(hash) ? "weather" : hash;
};
const go = (path: string) => { window.location.hash = path; window.scrollTo({ top: 0, behavior: "auto" }); };

function TravelHero({ hero, onExplore, dashboard = false, buttonLabel }: { hero?: Destination; onExplore: () => void; dashboard?: boolean; buttonLabel?: string }) {
  const Heading = dashboard ? "h2" : "h1";
  return (
    <section className="travel-hero" style={hero ? { backgroundImage: "linear-gradient(90deg, rgba(7,34,43,.85), rgba(9,41,48,.42) 54%, rgba(9,41,48,.12)), url('" + hero.image + "')" } : undefined}>
      <div className="travel-hero-content"><span className="travel-kicker light"><Compass size={16} /> TRAVEL WITH THE WEATHER</span>
        <Heading>Discover places.<br /><em>Follow the sky.</em></Heading>
        <p>Explore beautiful destinations, check local forecasts, and plan your next journey in one place.</p>
        <button className="travel-primary" onClick={onExplore}>{buttonLabel ?? (dashboard ? "Find places nearby" : "Explore tourism")} <ArrowRight size={18} /></button>
      </div>
      {hero && <div className="hero-credit"><span><MapPin size={15} /> {hero.name}, {hero.state}</span><PhotoCredit place={hero} /></div>}
    </section>);
}

function Landing({ places, onExplore, onOpen }: { places: Destination[]; onExplore: () => void; onOpen: (id: string) => void }) {
  const hero = places.find((p) => p.id === "munnar");
  return <main className="travel-main landing">
    <TravelHero hero={hero} onExplore={onExplore} />
    <div className="travel-section-head"><div><span className="travel-kicker">DESTINATION INSPIRATION</span><h2>Places to discover</h2></div>
      <button className="travel-text-button" onClick={onExplore}>Explore all <ArrowRight size={16} /></button></div>
    <div className="destination-grid">{places.filter((place) => place.id !== hero?.id).slice(0, 3).map((place) => <DestinationCard key={place.id} place={place} onOpen={() => onOpen(place.id)} />)}</div>
    <section className="travel-intro"><CloudSun size={28} /><div><h2>Travel with a clearer picture</h2><p>See live weather alongside destination guides, save favorites, and keep your trip plans together.</p></div></section>
  </main>;
}

function Dashboard({ places, user, favorites, onOpen, onFavorite, onWeather }: {
  places: Destination[]; user: User; favorites: string[]; onOpen: (id: string) => void; onFavorite: (id: string) => void;
  onWeather: (place: MapPoint) => void;
}) {
  const weather = useDestinationWeather(places);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  const [map, setMap] = useState(false);
  const filtered = useMemo(() => places.filter((p) =>
    (category === "All" || p.category === category) && (!savedOnly || favorites.includes(p.id)) &&
    (p.name + " " + p.state).toLowerCase().includes(query.toLowerCase().trim())
  ).sort((a, b) => travelScore(weather[b.id], user.interests.includes(b.category)) - travelScore(weather[a.id], user.interests.includes(a.category))),
  [places, category, savedOnly, favorites, query, user.interests, weather]);
  return <main className="travel-main">
    <TravelHero hero={places.find((place) => place.id === "munnar")} dashboard onExplore={() => {
      const heading = document.getElementById("nearby-heading");
      heading?.scrollIntoView({ behavior: "smooth", block: "start" });
      heading?.focus({ preventScroll: true });
    }} />
    <div className="travel-section-head dashboard-head"><div><span className="travel-kicker"><Compass size={16} /> YOUR TRAVEL DASHBOARD</span>
      <h1>Explore destinations</h1><p>Welcome, {user.name}. Find your next place and check its weather.</p></div>
      <button className="travel-secondary" onClick={() => go("trips")}><CalendarDays size={17} /> My trips</button>
    </div>
    <NearbyExplorer onWeather={onWeather} />
    <div className="travel-section-head"><div><span className="travel-kicker">DESTINATION GUIDES</span><h2>Featured destinations</h2></div></div>
    <div className="travel-filters">
      <label className="travel-search"><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search destinations" aria-label="Search destinations" /></label>
      <div className="filter-chips">{categories.map((item) => <button key={item} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}</div>
      <button className="travel-secondary" aria-pressed={savedOnly} onClick={() => setSavedOnly(!savedOnly)}><Heart size={16} fill={savedOnly ? "currentColor" : "none"} /> Saved</button>
      <button className="travel-secondary" aria-pressed={map} onClick={() => setMap(!map)}><Map size={16} /> {map ? "Show cards" : "Show map"}</button>
    </div>
    <p className="travel-result-count">{filtered.length} destinations · Ranked using your interests and current forecast</p>
    {filtered.length === 0 ? <div className="travel-empty"><h2>No matching destinations</h2><p>Try another search or change your filters.</p></div>
      : map ? <Suspense fallback={<p>Loading map…</p>}><TravelMap places={filtered} onOpen={onOpen} /></Suspense>
      : <div className="destination-grid">{filtered.map((place) => <DestinationCard key={place.id} place={place} forecast={weather[place.id]}
        saved={favorites.includes(place.id)} onOpen={() => onOpen(place.id)} onFavorite={() => onFavorite(place.id)} />)}</div>}
  </main>;
}

export function TravelApp() {
  const [path, setPath] = useState(route);
  const [places, setPlaces] = useState<Destination[]>(EMPTY);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [auth, setAuth] = useState<"login" | "register" | null>(null);
  const [pending, setPending] = useState("travel");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [editor, setEditor] = useState<{ trip?: Trip; selected?: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const destination = path.startsWith("destination/") ? places.find((p) => p.id === path.split("/")[1]) : undefined;
  const detailPlaces = useMemo(() => destination ? [destination] : EMPTY, [destination]);
  const detailWeather = useDestinationWeather(detailPlaces);

  useEffect(() => {
    const change = () => { setPath(route()); setError(""); };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      travelApi<Destination[]>("/destinations", "GET", undefined, controller.signal),
      travelApi<User | null>("/auth/me", "GET", undefined, controller.signal),
    ]).then(([catalog, account]) => {
      setPlaces(catalog); setUser(account);
    }).catch((err) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load travel services."); })
      .finally(() => { if (!controller.signal.aborted) setReady(true); });
    return () => controller.abort();
  }, [retry]);
  useEffect(() => {
    if (!user) { setFavorites([]); setTrips([]); return; }
    const controller = new AbortController();
    Promise.all([travelApi<string[]>("/favorites", "GET", undefined, controller.signal), travelApi<Trip[]>("/trips", "GET", undefined, controller.signal)])
      .then(([saved, plans]) => { setFavorites(saved); setTrips(plans); })
      .catch((err) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load your plans."); });
    return () => controller.abort();
  }, [user?.id]);

  function protectedGo(target: string) {
    if (!user) { setPending(target); setAuth("login"); return; }
    go(target);
  }
  function signedIn(account: User) {
    setUser(account); setAuth(null); setError(""); go(pending); setPending("travel");
  }
  async function logout() {
    try { await travelApi("/auth/logout", "POST"); setUser(null); setEditor(null); go("weather"); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not sign out."); }
  }
  async function favorite(id: string) {
    try { setFavorites(await travelApi<string[]>("/favorites/" + id, favorites.includes(id) ? "DELETE" : "PUT")); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update favorites."); }
  }
  async function deleteTrip(trip: Trip) {
    if (!window.confirm("Delete this trip?")) return;
    try { await travelApi("/trips/" + trip.id, "DELETE"); setTrips((previous) => previous.filter((item) => item.id !== trip.id)); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not delete trip."); }
  }
  function openWeather(place?: MapPoint) {
    if (place) {
      try { localStorage.setItem("skycast.location", JSON.stringify({ id: null, name: place.name,
        ...("state" in place ? { admin1: (place as Destination).state, country: "India", country_code: "IN" } : {}),
        latitude: place.latitude, longitude: place.longitude })); } catch { /* Storage may be disabled. */ }
    }
    go("weather");
  }
  const isProtected = path === "travel" || path === "trips" || path === "profile" || path.startsWith("destination/");
  const showLogin = isProtected && ready && !user;
  return <div className="travel-shell">
    <header className="travel-header">
      <a className="travel-brand" href="#weather" onClick={() => window.scrollTo({ top: 0 })}><span><CloudSun size={24} /></span><div>SkyCast <small>WEATHER & TRAVEL</small></div></a>
      <nav aria-label="Main navigation">
        <button className={path === "weather" ? "active" : ""} onClick={() => go("weather")}>Weather</button>
        <button className={path === "discover" || path === "travel" || path.startsWith("destination/") ? "active" : ""} onClick={() => go(user ? "travel" : "discover")}>Discover</button>
        {user && <button className={path === "trips" ? "active" : ""} onClick={() => go("trips")}>My trips</button>}
      </nav>
      <div className="travel-header-actions">{user ? <>
        <button className="travel-secondary" onClick={() => go("profile")}><UserRound size={16} /> {user.name}</button>
        <button className="travel-icon-button" onClick={logout} aria-label="Sign out"><LogOut size={18} /></button>
      </> : <>
        <button className="travel-text-button" onClick={() => { setPending(path === "weather" ? "weather" : "travel"); setAuth("login"); }}><LogIn size={16} /> Login</button>
        <button className="travel-primary" onClick={() => { setPending(path === "weather" ? "weather" : "travel"); setAuth("register"); }}>Sign up</button>
      </>}</div>
    </header>
    {error && <div className="travel-alert" role="alert">{error} <button onClick={() => { setError(""); setRetry((n) => n + 1); }}>Retry</button></div>}
    {path === "weather" ? <Suspense fallback={<p role="status">Loading weather dashboard…</p>}><WeatherDashboard discovery={
        <TravelHero hero={places.find((place) => place.id === "munnar")} dashboard buttonLabel="Explore tourism" onExplore={() => go(user ? "travel" : "discover")} />
      } /></Suspense>
      : !ready ? <main className="travel-main"><p role="status">Loading travel atlas…</p></main>
      : showLogin ? <main className="travel-main"><div className="travel-empty"><h1>Sign in to explore</h1><button className="travel-primary" onClick={() => { setPending(path); setAuth("login"); }}>Login</button></div></main>
      : path === "travel" && user ? <Dashboard places={places} user={user} favorites={favorites} onOpen={(id) => go("destination/" + id)} onFavorite={favorite} onWeather={openWeather} />
      : path === "trips" && user ? <TripsView trips={trips} places={places} onNew={() => setEditor({})} onEdit={(trip) => setEditor({ trip })} onDelete={deleteTrip} />
      : path === "profile" && user ? <ProfileView user={user} onSave={setUser} />
      : destination && user ? <DestinationDetails place={destination} forecast={detailWeather[destination.id]} saved={favorites.includes(destination.id)}
          onBack={() => go("travel")} onFavorite={() => favorite(destination.id)} onTrip={() => setEditor({ selected: destination.id })} onWeather={() => openWeather(destination)} />
      : <Landing places={places} onExplore={() => protectedGo("travel")} onOpen={(id) => protectedGo("destination/" + id)} />}
    {auth && <AuthDialog key={auth} initial={auth} onClose={() => setAuth(null)} onAuthenticated={signedIn} />}
    {editor && <TripEditor places={places} initial={editor.trip} selected={editor.selected} onClose={() => setEditor(null)}
      onSaved={(trip) => { setTrips((previous) => [...previous.filter((item) => item.id !== trip.id), trip]); setEditor(null); go("trips"); }} />}
    {path !== "weather" && <footer className="travel-footer"><span>SkyCast Travel Atlas</span><span>Weather by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · Destination photos credited on each card</span></footer>}
  </div>;
}
