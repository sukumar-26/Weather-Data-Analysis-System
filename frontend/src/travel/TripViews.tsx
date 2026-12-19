import { useState, type FormEvent } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { travelApi, type Destination, type Trip, type TripInput, type User } from "../travel";
import { useDialogFocus } from "./useDialogFocus";

const categories = ["Hills", "Nature", "Beach", "Wildlife"];

export function TripEditor({ places, initial, selected, onClose, onSaved }: {
  places: Destination[]; initial?: Trip; selected?: string; onClose: () => void; onSaved: (trip: Trip) => void;
}) {
  const [chosen, setChosen] = useState<string[]>(initial?.destinations ?? (selected ? [selected] : []));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useDialogFocus(onClose);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data: TripInput = { title: String(form.get("title")).trim(), start_date: String(form.get("start")),
      end_date: String(form.get("end")), destinations: chosen, notes: String(form.get("notes")).trim() };
    if (!chosen.length) { setError("Choose at least one destination."); return; }
    if (data.end_date < data.start_date) { setError("End date must be on or after the start date."); return; }
    setBusy(true); setError("");
    try { onSaved(await travelApi<Trip>(initial ? "/trips/" + initial.id : "/trips", initial ? "PUT" : "POST", data)); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to save trip."); }
    finally { setBusy(false); }
  }
  return <div className="travel-overlay"><section ref={dialog} className="travel-dialog" role="dialog" aria-modal="true" aria-labelledby="trip-title">
    <button type="button" className="travel-icon-close" onClick={onClose} aria-label="Close"><X size={20} /></button>
    <span className="travel-kicker">TRIP PLANNER</span><h2 id="trip-title">{initial ? "Edit trip" : "Plan a trip"}</h2>
    <form className="travel-form" onSubmit={submit}>
      <label>Trip name<input name="title" required maxLength={100} defaultValue={initial?.title} placeholder="My weekend getaway" /></label>
      <div className="form-row"><label>Start date<input name="start" type="date" required defaultValue={initial?.start_date} /></label>
        <label>End date<input name="end" type="date" required defaultValue={initial?.end_date} /></label></div>
      <fieldset><legend>Destinations</legend><div className="check-grid">{places.map((place) => <label key={place.id}>
        <input type="checkbox" checked={chosen.includes(place.id)} onChange={(event) => setChosen(event.target.checked ? [...chosen, place.id] : chosen.filter((id) => id !== place.id))} /> {place.name}
      </label>)}</div></fieldset>
      <label>Notes<textarea name="notes" maxLength={1000} defaultValue={initial?.notes} placeholder="Add plans or reminders" /></label>
      {error && <p role="alert" className="travel-error">{error}</p>}
      <button className="travel-primary" disabled={busy}>{busy ? "Saving…" : "Save trip"} <Check size={17} /></button>
    </form>
  </section></div>;
}

export function TripsView({ trips, places, onNew, onEdit, onDelete }: {
  trips: Trip[]; places: Destination[]; onNew: () => void; onEdit: (trip: Trip) => void; onDelete: (trip: Trip) => void;
}) {
  return <main className="travel-main"><div className="travel-section-head"><div><span className="travel-kicker">YOUR TRAVEL PLANS</span><h1>My trips</h1></div>
    <button className="travel-primary" onClick={onNew}><Plus size={17} /> New trip</button></div>
    {trips.length === 0 ? <div className="travel-empty"><h2>Your trip list is empty</h2><p>Choose a destination and add dates to start planning.</p><button className="travel-primary" onClick={onNew}>Plan your first trip</button></div>
      : <div className="trip-grid">{trips.map((trip) => <article className="detail-panel" key={trip.id}>
        <span className="travel-kicker">{trip.start_date} – {trip.end_date}</span><h2>{trip.title}</h2>
        <p>{trip.destinations.map((id) => places.find((p) => p.id === id)?.name ?? id).join(" · ")}</p>
        {trip.notes && <p>{trip.notes}</p>}
        <div className="detail-actions"><button className="travel-secondary" onClick={() => onEdit(trip)}><Pencil size={15} /> Edit</button>
          <button className="travel-secondary" onClick={() => onDelete(trip)}><Trash2 size={15} /> Delete</button></div>
      </article>)}</div>}
  </main>;
}

export function ProfileView({ user, onSave }: { user: User; onSave: (user: User) => void }) {
  const [interests, setInterests] = useState(user.interests);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const updated = await travelApi<User>("/profile", "PUT", { name: form.get("name"), interests });
      onSave(updated); setMessage("Profile saved.");
    } catch (err) { setMessage(err instanceof Error ? err.message : "Could not save profile."); }
  }
  return <main className="travel-main"><div className="travel-section-head"><div><span className="travel-kicker">TRAVELLER SETTINGS</span><h1>My profile</h1></div></div>
    <section className="detail-panel profile-panel"><form className="travel-form" onSubmit={submit}>
      <label>Display name<input name="name" defaultValue={user.name} required maxLength={60} /></label>
      <label>Email address<input value={user.email} readOnly /></label>
      <fieldset><legend>Travel interests</legend><div className="check-grid">{categories.map((category) => <label key={category}>
        <input type="checkbox" checked={interests.includes(category)} onChange={(event) => setInterests(event.target.checked ? [...interests, category] : interests.filter((item) => item !== category))} /> {category}
      </label>)}</div></fieldset>
      <button className="travel-primary">Save profile</button>{message && <p role="status">{message}</p>}
    </form></section></main>;
}
