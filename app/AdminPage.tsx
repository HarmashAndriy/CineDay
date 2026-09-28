import { FormEvent, useCallback, useEffect, useState } from "react";

const ADMIN_TOKEN_KEY = "campus:admin-session:v1";

type CampusAdminUser = { id:string; email:string; name:string; programme:string; university:string; language:string; scheduleCount:number; deadlineCount:number; onboardingComplete:boolean; createdAt:string; lastSignInAt:string|null; stateUpdatedAt:string|null };
type CampusAdminResponse = { generatedAt:string; summary:{ totalUsers:number; signedIn7d:number; onboarded:number; withSchedule:number; totalClasses:number; totalDeadlines:number }; users:CampusAdminUser[] };

function formatDate(value: string | null) {
  if (!value) return "Never";
  return new Intl.DateTimeFormat("en-GB", { day:"numeric", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit" }).format(new Date(value));
}

function AdminLogin({ error, loading, login }: { error:string; loading:boolean; login:(password:string)=>void }) {
  const [password, setPassword] = useState("");
  function submit(event: FormEvent) { event.preventDefault(); if (password.trim()) login(password.trim()); }
  return <main className="campus-admin-login"><a href="/" className="campus-admin-brand"><span>▤</span><strong>campus</strong></a><form onSubmit={submit}><p>PRIVATE AREA</p><h1>Campus statistics</h1><span>Enter the administrator password to view private account statistics.</span><label>Admin password<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" placeholder="••••••••••••"/></label>{error && <div className="campus-admin-error" role="alert">{error}</div>}<button disabled={loading || !password.trim()}>{loading ? "Opening…" : "Open dashboard"}</button></form></main>;
}

export function AdminPage() {
  const [token, setToken] = useState(() => sessionStorage.getItem(ADMIN_TOKEN_KEY) || "");
  const [data, setData] = useState<CampusAdminResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Campus — Admin";
    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const previous = robots?.content;
    if (robots) robots.content = "noindex, nofollow";
    return () => { if (robots && previous) robots.content = previous; };
  }, []);

  const load = useCallback(async (password: string) => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/users", { headers:{ Authorization:`Bearer ${password}` }, cache:"no-store" });
      const body = await response.json().catch(() => ({})) as CampusAdminResponse & { error?:string };
      if (!response.ok) throw new Error(body.error || "The dashboard could not be loaded.");
      setData(body); setError("");
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "The dashboard could not be loaded.";
      setError(message); setData(null);
      if (/password/i.test(message)) { sessionStorage.removeItem(ADMIN_TOKEN_KEY); setToken(""); }
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (token) void load(token); }, [load, token]);
  function login(password:string) { sessionStorage.setItem(ADMIN_TOKEN_KEY,password); setToken(password); }
  function logout() { sessionStorage.removeItem(ADMIN_TOKEN_KEY); setToken(""); setData(null); setError(""); }
  async function deleteUser(user: CampusAdminUser) {
    const firstConfirmation = window.confirm(`Delete ${user.email}?\n\nThis permanently removes the account, timetable, tasks, deadlines and preferences.`);
    if (!firstConfirmation) return;
    const typedEmail = window.prompt(`Final confirmation\n\nType the user's email exactly to permanently delete the account:\n${user.email}`);
    if (typedEmail?.trim().toLowerCase() !== user.email.toLowerCase()) {
      if (typedEmail !== null) setError("The email did not match. Nothing was deleted.");
      return;
    }
    setDeletingUserId(user.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/users", { method:"DELETE", headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json" }, body:JSON.stringify({userId:user.id,email:user.email}) });
      const body = await response.json().catch(() => ({})) as { error?:string };
      if (!response.ok) throw new Error(body.error || "The user could not be deleted.");
      setNotice(`${user.email} was permanently deleted.`);
      await load(token);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "The user could not be deleted.");
    } finally { setDeletingUserId(null); }
  }

  if (!token || (!data && !loading)) return <AdminLogin error={error} loading={loading} login={login}/>;
  if (!data) return <main className="campus-admin-loading"><span/><p>Loading Campus statistics…</p></main>;

  const metrics: Array<[number,string]> = [[data.summary.totalUsers,"Registered users"],[data.summary.signedIn7d,"Signed in · 7 days"],[data.summary.onboarded,"Finished setup"],[data.summary.withSchedule,"Imported a timetable"],[data.summary.totalClasses,"Saved classes"],[data.summary.totalDeadlines,"Deadlines"]];
  return <main className="campus-admin-shell"><header><a href="/" className="campus-admin-brand"><span>▤</span><strong>campus</strong><small>ADMIN</small></a><div><span>Updated {formatDate(data.generatedAt)}</span><button onClick={() => void load(token)} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button><button onClick={logout}>Log out</button></div></header><section className="campus-admin-heading"><p>PRIVATE CAMPUS ANALYTICS</p><h1>Your users,<br/>at a glance.</h1><span>Names and emails are visible only on this password-protected page. Home addresses and timetable details are never exposed here.</span></section>{error && <div className="campus-admin-error">{error}</div>}{notice && <div className="campus-admin-success" role="status">{notice}</div>}<section className="campus-admin-metrics">{metrics.map(([value,label]) => <article key={label}><strong>{value}</strong><span>{label}</span></article>)}</section><section className="campus-admin-users"><div className="campus-admin-section-heading"><div><p>ACCOUNTS</p><h2>Registered students</h2></div><span>{data.users.length} total</span></div><div className="campus-admin-table-wrap"><table><thead><tr><th>Student</th><th>Programme</th><th>University</th><th>Usage</th><th>Last sign-in</th><th>Joined</th><th>Actions</th></tr></thead><tbody>{data.users.map(user => <tr key={user.id}><td><strong>{user.name || "Setup not finished"}</strong><span>{user.email}</span></td><td>{user.programme || "—"}</td><td>{user.university || "—"}</td><td><b>{user.scheduleCount}</b> classes · <b>{user.deadlineCount}</b> deadlines</td><td>{formatDate(user.lastSignInAt)}</td><td>{formatDate(user.createdAt)}</td><td><button className="campus-admin-delete" disabled={deletingUserId !== null} onClick={() => void deleteUser(user)}>{deletingUserId === user.id ? "Deleting…" : "Delete user"}</button></td></tr>)}</tbody></table>{!data.users.length && <div className="campus-admin-empty">No registered users yet.</div>}</div></section></main>;
}
