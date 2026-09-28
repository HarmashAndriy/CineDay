import { FormEvent, useState } from "react";
import { supabase } from "./supabase";
import { useI18n } from "./i18n";

export function AuthScreen() {
  const { language, setLanguage, t } = useI18n();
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
    else if (mode === "signup" && !result.data.session) setMessage(t("Check your email to confirm your account, then log in."));
  }

  async function resetPassword() {
    if (!email) { setMessage(t("Enter your email address first.")); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    setMessage(error ? error.message : t("Password reset email sent."));
  }

  return <main className="auth-page"><section className="auth-card"><div className="auth-brand"><span>✦</span><strong>campus</strong><div className="language-switch compact">{(["en","uk","pl"] as const).map(code => <button className={language === code ? "active" : ""} key={code} onClick={() => setLanguage(code)}>{code.toUpperCase()}</button>)}</div></div><p className="eyebrow">STUDENT COMPANION</p><h1>{t(mode === "login" ? "Welcome back" : "Create your account")}</h1><p className="auth-copy">{t("Your timetable, deadlines and daily plan—private to your account.")}</p><form onSubmit={submit}><label>{t("Email")}<input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com"/></label><label>{t("Password")}<input required minLength={6} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 6 characters"/></label>{message && <p className="auth-message" role="status">{message}</p>}<button className="primary-button" disabled={busy}>{t(busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account")}</button></form>{mode === "login" && <button className="auth-link" onClick={resetPassword}>{t("Forgot password?")}</button>}<div className="auth-switch"><span>{t(mode === "login" ? "New here?" : "Already have an account?")}</span><button onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); }}>{t(mode === "login" ? "Create account" : "Log in")}</button></div></section></main>;
}
