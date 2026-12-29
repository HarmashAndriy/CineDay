import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type {
  AdminAnalyticsResponse,
  AnalyticsBreakdownItem,
  AnalyticsLiveSession,
  AnalyticsRecentVisit,
} from "./analytics-types";

const ADMIN_TOKEN_KEY = "cineday:admin-session:v1";
const REFRESH_INTERVAL_MS = 15_000;
const MIN_SESSION_SAMPLE = 10;

function quarterOptions(count = 6) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentQuarter = Math.floor(now.getMonth() / 3) + 1;
  return Array.from({ length: count }, (_, index) => {
    const absoluteQuarter = currentYear * 4 + currentQuarter - 1 - index;
    const year = Math.floor(absoluteQuarter / 4);
    const quarter = (absoluteQuarter % 4) + 1;
    return { value: `${year}-${quarter}`, label: `Q${quarter} ${year}`, year, quarter };
  });
}

function readAdminToken() {
  return window.sessionStorage.getItem(ADMIN_TOKEN_KEY) ?? "";
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("uk-UA").format(value);
}

function formatDuration(value: number) {
  if (value <= 0) return "—";
  if (value < 60) return `${value} с`;
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  if (minutes < 60) return seconds > 0 ? `${minutes} хв ${seconds} с` : `${minutes} хв`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours} год ${rest} хв` : `${hours} год`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: "Europe/Warsaw",
    weekday: "short",
    day: "numeric",
  }).format(new Date(`${value}T12:00:00Z`)).replace(".", "");
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: "Europe/Warsaw",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}

function formatVisitDate(value: string) {
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: "Europe/Warsaw",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value)).replace(" р.", "");
}

function timeAgo(value: string) {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1_000));
  if (seconds < 10) return "щойно";
  if (seconds < 60) return `${seconds} с тому`;
  return `${Math.floor(seconds / 60)} хв тому`;
}

function pathLabel(path: string, pageTitle?: string) {
  if (path.includes("/film/")) return pageTitle ?? "Сторінка фільму";
  return path === "/repertuar" ? "Репертуар" : "Сеанси";
}

function cityLabel(city: AnalyticsLiveSession["city"]) {
  return city === "krakow" ? "Краків" : "Варшава";
}

function deviceLabel(device: AnalyticsLiveSession["device"]) {
  if (device === "mobile") return "телефон";
  if (device === "tablet") return "планшет";
  return "комп’ютер";
}

function referrerLabel(referrer: string) {
  if (referrer === "direct") return "прямий перехід";
  if (referrer === "internal") return "всередині сайту";
  return referrer;
}

function recentVisitDetails(visit: AnalyticsRecentVisit) {
  const details: string[] = [];
  if (visit.city) details.push(cityLabel(visit.city));
  if (visit.path) details.push(pathLabel(visit.path, visit.pageTitle));
  if (visit.device) details.push(deviceLabel(visit.device));
  return details.join(" · ");
}

function BreakdownCard({ title, items }: { title: string; items: AnalyticsBreakdownItem[] }) {
  const maximum = Math.max(...items.map((item) => item.value), 1);
  return (
    <section className="admin-panel admin-breakdown">
      <h2>{title}</h2>
      {items.length > 0 ? (
        <div className="admin-breakdown-list">
          {items.map((item) => (
            <div className="admin-breakdown-row" key={item.key}>
              <div className="admin-breakdown-label">
                <span>{item.label}</span>
                <strong>{formatNumber(item.value)}</strong>
              </div>
              <div className="admin-progress" aria-hidden="true">
                <span style={{ width: `${Math.max(4, item.value / maximum * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : <p className="admin-empty-copy">Даних поки немає</p>}
    </section>
  );
}

function LoginPanel({
  error,
  loading,
  onLogin,
}: {
  error: string;
  loading: boolean;
  onLogin: (password: string) => void;
}) {
  const [password, setPassword] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.trim()) onLogin(password.trim());
  }

  return (
    <main className="admin-login-shell">
      <a className="admin-login-brand" href="/" aria-label="CineDay — на сайт">
        <span className="brand-mark" aria-hidden="true">C</span>
        <span>CineDay</span>
      </a>
      <section className="admin-login-card">
        <span className="admin-lock" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M7.5 10V7.5a4.5 4.5 0 0 1 9 0V10m-10 0h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z" /></svg>
        </span>
        <p className="section-kicker">Приватний розділ</p>
        <h1>Панель адміністратора</h1>
        <p>Введи пароль, щоб переглянути живу статистику CineDay.</p>
        <form onSubmit={submit}>
          <label htmlFor="admin-password">Пароль</label>
          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            placeholder="••••••••••••"
          />
          {error && <p className="admin-form-error" role="alert">{error}</p>}
          <button type="submit" disabled={loading || !password.trim()}>
            {loading ? "Входимо…" : "Увійти"}
          </button>
        </form>
        <p className="admin-login-note">Пароль зберігається лише до закриття цієї вкладки.</p>
      </section>
    </main>
  );
}

export function AdminPage() {
  const [token, setToken] = useState(readAdminToken);
  const [data, setData] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [authAttempt, setAuthAttempt] = useState(0);
  const reportOptions = useMemo(() => quarterOptions(), []);
  const [reportQuarter, setReportQuarter] = useState(reportOptions[0].value);
  const [exportingReport, setExportingReport] = useState(false);
  const [reportError, setReportError] = useState("");

  useEffect(() => {
    document.title = "CineDay — Адмін";
    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const previousRobots = robots?.content;
    if (robots) robots.content = "noindex, nofollow";
    return () => {
      document.title = "CineDay";
      if (robots && previousRobots) robots.content = previousRobots;
    };
  }, []);

  const load = useCallback(async (adminToken: string, silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const response = await fetch("/api/admin/analytics", {
        headers: { Authorization: `Bearer ${adminToken}` },
        cache: "no-store",
      });
      const body = await response.json().catch(() => ({})) as AdminAnalyticsResponse & { error?: string; code?: string };
      if (!response.ok) {
        if (response.status === 401) {
          window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
          setToken("");
          setData(null);
        }
        throw new Error(body.error ?? "Не вдалося завантажити статистику.");
      }
      setData(body);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Не вдалося завантажити статистику.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    const initialLoad = window.setTimeout(() => void load(token), 0);
    const interval = window.setInterval(() => void load(token, true), REFRESH_INTERVAL_MS);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [authAttempt, load, token]);

  const maximumTrend = useMemo(
    () => Math.max(...(data?.trend.map((day) => day.pageviews) ?? [1]), 1),
    [data],
  );

  const arrivalBuckets = useMemo(() => {
    const hours = data?.breakdowns.hours ?? [];
    return Array.from({ length: 12 }, (_, index) => {
      const startHour = index * 2;
      return {
        key: String(startHour),
        label: `${String(startHour).padStart(2, "0")}–${String(startHour + 2).padStart(2, "0")}`,
        value: (hours[startHour]?.value ?? 0) + (hours[startHour + 1]?.value ?? 0),
      };
    });
  }, [data]);

  const maximumArrivals = useMemo(
    () => Math.max(...arrivalBuckets.map((bucket) => bucket.value), 1),
    [arrivalBuckets],
  );

  const busiestArrivalBucket = useMemo(
    () => arrivalBuckets.reduce((busiest, bucket) => (
      bucket.value > busiest.value ? bucket : busiest
    ), arrivalBuckets[0] ?? { key: "0", label: "00–02", value: 0 }),
    [arrivalBuckets],
  );

  function login(password: string) {
    window.sessionStorage.setItem(ADMIN_TOKEN_KEY, password);
    setError("");
    setToken(password);
    setAuthAttempt((attempt) => attempt + 1);
  }

  function logout() {
    window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    setToken("");
    setData(null);
    setError("");
  }

  async function downloadQuarterReport() {
    const [year, quarter] = reportQuarter.split("-").map(Number);
    setExportingReport(true);
    setReportError("");
    try {
      const response = await fetch(`/api/admin/analytics/export?year=${year}&quarter=${quarter}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error ?? "Не вдалося сформувати квартальний звіт.");
      }
      const workbook = await response.blob();
      const objectUrl = URL.createObjectURL(workbook);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `CineDay-analytics-${year}-Q${quarter}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
    } catch (exportError) {
      setReportError(exportError instanceof Error ? exportError.message : "Не вдалося сформувати квартальний звіт.");
    } finally {
      setExportingReport(false);
    }
  }

  if (!token) {
    return <LoginPanel error={error} loading={loading} onLogin={login} />;
  }

  if (!data && loading) {
    return (
      <main className="admin-loading" role="status">
        <span className="admin-spinner" aria-hidden="true" />
        <p>Завантажуємо статистику…</p>
      </main>
    );
  }

  if (!data) {
    return <LoginPanel error={error} loading={loading} onLogin={login} />;
  }

  const hasReliableSessionSample = data.summary.sessions7d >= MIN_SESSION_SAMPLE;
  const sessionsUntilReliable = Math.max(0, MIN_SESSION_SAMPLE - data.summary.sessions7d);

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <a className="admin-brand" href="/">
          <span className="brand-mark" aria-hidden="true">C</span>
          <span>CineDay</span>
          <small>ADMIN</small>
        </a>
        <div className="admin-actions">
          <span className="admin-updated">
            <span className={`admin-refresh-dot ${refreshing ? "refreshing" : ""}`} aria-hidden="true" />
            {refreshing ? "Оновлюємо…" : `Оновлено о ${formatTime(data.generatedAt)}`}
          </span>
          <button className="admin-refresh-button" type="button" onClick={() => void load(token, true)} disabled={refreshing} aria-label="Оновити статистику">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6M20 5v6h-6" /></svg>
          </button>
          <button className="admin-logout" type="button" onClick={logout}>Вийти</button>
        </div>
      </header>

      <section className="admin-heading">
        <div>
          <p className="section-kicker">СТАТИСТИКА В РЕАЛЬНОМУ ЧАСІ</p>
          <h1>Що відбувається<br />на CineDay?</h1>
        </div>
        <div className="admin-heading-aside">
          <p>Анонімна статистика без збереження IP, імен чи контактних даних. “Відвідувач” — це один браузер.</p>
          <div className="admin-report-export">
            <label>
              <span className="sr-only">Квартал звіту</span>
              <select value={reportQuarter} onChange={(event) => setReportQuarter(event.target.value)} disabled={exportingReport}>
                {reportOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => void downloadQuarterReport()} disabled={exportingReport}>
              <span aria-hidden="true">↓</span>
              {exportingReport ? "Формуємо…" : "Завантажити Excel"}
            </button>
          </div>
        </div>
      </section>

      {error && <div className="admin-banner" role="alert">{error}</div>}
      {reportError && <div className="admin-banner" role="alert">{reportError}</div>}

      <section className="admin-metrics" aria-label="Основні показники">
        <article className="admin-metric">
          <span>Останні 7 днів</span>
          <strong>{formatNumber(data.summary.bookingClicks7d ?? 0)}</strong>
          <p>Переходи до бронювання</p>
          <small>Сьогодні · {formatNumber(data.summary.bookingClicksToday ?? 0)}</small>
        </article>
        <article className="admin-metric admin-metric-live">
          <span className="admin-live-pill"><i aria-hidden="true" /> LIVE</span>
          <strong>{formatNumber(data.summary.online)}</strong>
          <p>зараз онлайн</p>
          <small>активні за останні {data.liveWindowSeconds} секунд</small>
        </article>
        <article className="admin-metric">
          <span>Сьогодні</span>
          <strong>{formatNumber(data.summary.visitorsToday)}</strong>
          <p>відвідувачів</p>
        </article>
        <article className="admin-metric">
          <span>Сьогодні</span>
          <strong>{formatNumber(data.summary.pageviewsToday)}</strong>
          <p>переглядів сторінок</p>
        </article>
        <article className="admin-metric">
          <span>Останні 7 днів</span>
          <strong>{formatNumber(data.summary.visitors7d)}</strong>
          <p>відвідувачів</p>
          <small>{formatNumber(data.summary.pageviews7d)} переглядів</small>
        </article>
        <article className="admin-metric admin-metric-duration">
          <span>Останні 7 днів</span>
          <strong>{hasReliableSessionSample ? formatDuration(data.summary.medianTime7dSeconds) : "—"}</strong>
          <p>типовий активний час</p>
          <small>{hasReliableSessionSample
            ? `медіана · середнє ${formatDuration(data.summary.averageTime7dSeconds)}`
            : `ще ${sessionsUntilReliable} до надійної вибірки`}</small>
        </article>
        <article className="admin-metric admin-metric-engagement">
          <span>Останні 7 днів</span>
          <strong>{hasReliableSessionSample ? `${data.summary.engagedSessions7dPercent}%` : "—"}</strong>
          <p>залучених сесій</p>
          <small>{hasReliableSessionSample
            ? `${formatNumber(data.summary.sessions7d)} сесій у вибірці`
            : `${formatNumber(data.summary.sessions7d)} із ${MIN_SESSION_SAMPLE} сесій`}</small>
        </article>
      </section>

      <section className="admin-main-grid">
        <section className="admin-panel admin-trend-panel">
          <div className="admin-panel-heading">
            <div>
              <p className="section-kicker">ОСТАННІ 7 ДНІВ</p>
              <h2>Активність</h2>
            </div>
            <div className="admin-chart-legend"><span><i className="views" /> Перегляди</span><span><i className="visitors" /> Відвідувачі</span></div>
          </div>
          <div className="admin-chart">
            {data.trend.map((day) => (
              <div className="admin-chart-day" key={day.date}>
                <div className="admin-bars" title={`${day.pageviews} переглядів · ${day.visitors} відвідувачів`}>
                  <span className="admin-bar-views" style={{ height: `${day.pageviews ? Math.max(8, day.pageviews / maximumTrend * 100) : 2}%` }} />
                  <span className="admin-bar-visitors" style={{ height: `${day.visitors ? Math.max(8, day.visitors / maximumTrend * 100) : 2}%` }} />
                </div>
                <strong>{day.pageviews}</strong>
                <span>{formatDate(day.date)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="admin-panel admin-live-console">
          <div className="admin-panel-heading">
            <div>
              <p className="section-kicker">АВТООНОВЛЕННЯ</p>
              <h2>Жива консоль</h2>
            </div>
            <span className="admin-console-status"><i aria-hidden="true" /> онлайн</span>
          </div>
          <div className="admin-console-list" aria-live="polite">
            {data.live.length > 0 ? data.live.map((session) => (
              <div className="admin-console-row" key={session.id}>
                <span className="admin-console-time">{timeAgo(session.lastSeen)}</span>
                <div>
                  <strong>{cityLabel(session.city)} · {pathLabel(session.path, session.pageTitle)}</strong>
                  <small>{session.language.toUpperCase()} · {deviceLabel(session.device)} · {referrerLabel(session.referrer)}</small>
                </div>
                <span className="admin-session-id">#{session.id.slice(0, 4)}</span>
              </div>
            )) : (
              <div className="admin-console-empty">
                <span aria-hidden="true">○</span>
                <p>Зараз ніхто не переглядає сайт</p>
                <small>Нові відвідувачі з’являться тут автоматично.</small>
              </div>
            )}
          </div>
        </section>
      </section>

      <section className="admin-arrivals-grid">
        <section className="admin-panel admin-hours-panel">
          <div className="admin-panel-heading">
            <div>
              <p className="section-kicker">ОСТАННІ 7 ДНІВ · ЧАС ВАРШАВИ</p>
              <h2>Коли заходять</h2>
            </div>
            {busiestArrivalBucket.value > 0 && (
              <span className="admin-hours-peak">
                Найчастіше <strong>{busiestArrivalBucket.label}</strong>
              </span>
            )}
          </div>
          <div className="admin-hour-chart" aria-label="Кількість входів за двогодинними проміжками">
            {arrivalBuckets.map((bucket) => (
              <div className="admin-hour-bucket" key={bucket.key} title={`${bucket.label}: ${bucket.value} входів`}>
                <strong>{bucket.value || ""}</strong>
                <div className="admin-hour-track" aria-hidden="true">
                  <span style={{ height: `${bucket.value ? Math.max(8, bucket.value / maximumArrivals * 100) : 2}%` }} />
                </div>
                <small>{bucket.label.slice(0, 2)}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="admin-panel admin-recent-visits">
          <div className="admin-panel-heading">
            <div>
              <p className="section-kicker">ОСТАННІ СЕСІЇ</p>
              <h2>Останні входи</h2>
            </div>
            <span className="admin-recent-timezone">Europe/Warsaw</span>
          </div>
          <div className="admin-recent-list">
            {(data.recentVisits ?? []).length > 0 ? data.recentVisits.slice(0, 10).map((visit) => {
              const details = recentVisitDetails(visit);
              return (
                <div className="admin-recent-row" key={visit.id}>
                  <div>
                    <strong>{formatVisitDate(visit.startedAt)}</strong>
                    <small>{details || "Деталі з’являтимуться для нових входів"}</small>
                  </div>
                  <span>{formatNumber(visit.pageviews)} перегл.</span>
                </div>
              );
            }) : (
              <div className="admin-recent-empty">
                <p>Входів за останні 7 днів ще немає.</p>
              </div>
            )}
          </div>
        </section>
      </section>

      <section className="admin-breakdown-grid">
        <BreakdownCard title="Популярні сторінки" items={data.breakdowns.pages} />
        <BreakdownCard title="Мови" items={data.breakdowns.languages} />
        <BreakdownCard title="Міста" items={data.breakdowns.cities} />
        <BreakdownCard title="Пристрої" items={data.breakdowns.devices} />
        <BreakdownCard title="Звідки приходять" items={data.breakdowns.referrers} />
      </section>

      <footer className="admin-footer">
        <p><span className="status-dot" aria-hidden="true" /> CineDay Analytics · приватно</p>
        <p>Панель автоматично оновлюється кожні 15 секунд.</p>
      </footer>
    </main>
  );
}
