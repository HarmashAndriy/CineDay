import { FormEvent, useState } from "react";
import { supabase } from "./supabase";

export function AuthScreen() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    const result = mode === "login"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
    setBusy(false);
    if (result.error) setMessage(result.error.message);
    else if (mode === "signup" && !result.data.session) setMessage("Check your email to confirm your account, then log in.");
  }

  async function resetPassword() {
    if (!email) { setMessage("Enter your email address first."); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    setMessage(error ? error.message : "Password reset email sent.");
  }

  return <main className="auth-page"><section className="auth-card"><div className="auth-brand"><span>✦</span><strong>campus</strong></div><p className="eyebrow">STUDENT COMPANION</p><h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1><p className="auth-copy">Your timetable, deadlines and daily plan—private to your account.</p><form onSubmit={submit}><label>Email<input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com"/></label><label>Password<input required minLength={6} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 6 characters"/></label>{message && <p className="auth-message" role="status">{message}</p>}<button className="primary-button" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}</button></form>{mode === "login" && <button className="auth-link" onClick={resetPassword}>Forgot password?</button>}<div className="auth-switch"><span>{mode === "login" ? "New here?" : "Already have an account?"}</span><button onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); }}>{mode === "login" ? "Create account" : "Log in"}</button></div></section></main>;
}
