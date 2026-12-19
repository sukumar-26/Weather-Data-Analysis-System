import { useState, type FormEvent } from "react";
import { ArrowRight, LockKeyhole, X } from "lucide-react";
import { travelApi, type User } from "../travel";
import { useDialogFocus } from "./useDialogFocus";

export function AuthDialog({ initial, onClose, onAuthenticated }: {
  initial: "login" | "register"; onClose: () => void; onAuthenticated: (user: User) => void;
}) {
  const [mode, setMode] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useDialogFocus(onClose);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      const user = await travelApi<User>("/auth/" + mode, "POST", {
        email: form.get("email"), password: form.get("password"),
        ...(mode === "register" ? { name: form.get("name") } : {}),
      });
      onAuthenticated(user);
    } catch (err) { setError(err instanceof Error ? err.message : "Sign-in failed."); }
    finally { setBusy(false); }
  }
  return <div className="travel-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialog} className="travel-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <button className="travel-icon-close" type="button" onClick={onClose} aria-label="Close"><X size={20} /></button>
      <span className="travel-kicker"><LockKeyhole size={15} /> TRAVELLER ACCOUNT</span>
      <h2 id="auth-title">{mode === "login" ? "Welcome back" : "Create your account"}</h2>
      <p>{mode === "login" ? "Sign in to your travel dashboard and saved trips." : "Save destinations and build your personal trip plans."}</p>
      <form className="travel-form" onSubmit={submit}>
        {mode === "register" && <label>Your name<input autoFocus name="name" required maxLength={60} autoComplete="name" /></label>}
        <label>Email address<input autoFocus={mode === "login"} name="email" type="email" required maxLength={254} autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required minLength={10} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>
        {mode === "register" && <small>Use at least 10 characters.</small>}
        {error && <p className="travel-error" role="alert">{error}</p>}
        <button className="travel-primary" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"} <ArrowRight size={17} /></button>
      </form>
      <p className="auth-switch">{mode === "login" ? "New to SkyCast?" : "Already have an account?"} <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>{mode === "login" ? "Sign up" : "Sign in"}</button></p>
    </section>
  </div>;
}
