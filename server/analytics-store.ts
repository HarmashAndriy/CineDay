import { createHash, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";
import type {
  AdminAnalyticsResponse,
  AnalyticsBreakdownItem,
  AnalyticsDevice,
  AnalyticsLiveSession,
  AnalyticsRecentVisit,
  AnalyticsTrackPayload,
  QuarterlyAnalyticsReport,
} from "../app/analytics-types";
import type { AudienceLanguage, CityId } from "../app/schedule-types";
import { isTrackablePath, parseFilmPath } from "../app/movie-route.ts";

const ANALYTICS_STORE = "cineday-analytics";
const LIVE_STORE = "cineday-live";
const LIVE_WINDOW_SECONDS = 90;
const SESSION_GAP_MS = 30 * 60_000;
const LIVE_RETENTION_MS = 7 * 86_400_000;
const MAX_DAILY_VISITORS = 10_000;
const MAX_COUNTER_KEYS = 100;
const WARSAW_TIMEZONE = "Europe/Warsaw";

type Counter = Record<string, number>;

type DailyAnalytics = {
  bookingClicks?: number;
  date: string;
  pageviews: number;
  sessions: number;
  activeSeconds: number;
  sessionDetails: Record<string, StoredSession>;
  visitors: string[];
  pages: Counter;
  pageTitles: Record<string, string>;
  languages: Counter;
  cities: Counter;
  devices: Counter;
  referrers: Counter;
  hours: number[];
  updatedAt: string;
};

type StoredLiveSession = AnalyticsLiveSession & {
  pageviews: number;
  sessionStartedAt: string;
  activeSeconds: number;
  entryPath?: string;
  entryLanguage?: AudienceLanguage;
  entryCity?: CityId;
  entryDevice?: AnalyticsDevice;
  entryReferrer?: string;
  entryPageTitle?: string;
};

type StoredSession = {
  id: string;
  startedAt: string;
  lastSeen: string;
  activeSeconds: number;
  pageviews: number;
  path?: string;
  language?: AudienceLanguage;
  city?: CityId;
  device?: AnalyticsDevice;
  referrer?: string;
  pageTitle?: string;
};

function store(name: string) {
  return getStore({ name, consistency: "strong" });
}

function dateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: WARSAW_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    hour: Number(value("hour")),
  };
}

function previousDates(today: string, count: number) {
  const cursor = new Date(`${today}T12:00:00Z`);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(cursor.getTime() - (count - index - 1) * 86_400_000);
    return date.toISOString().slice(0, 10);
  });
}

function datesBetween(startDate: string, endDate: string) {
  const start = new Date(`${startDate}T12:00:00Z`);
  const end = new Date(`${endDate}T12:00:00Z`);
  const count = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
  return Array.from({ length: Math.max(0, count) }, (_, index) => (
    new Date(start.getTime() + index * 86_400_000).toISOString().slice(0, 10)
  ));
}

function visitorHash(visitorId: string) {
  return createHash("sha256").update(visitorId).digest("hex").slice(0, 24);
}

function sessionId(hashedVisitor: string, startedAt: string) {
  return createHash("sha256").update(`${hashedVisitor}:${startedAt}`).digest("hex").slice(0, 24);
}

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[middle - 1] + sorted[middle]) / 2)
    : sorted[middle];
}

function engagedPercent(sessions: StoredSession[]) {
  if (sessions.length === 0) return 0;
  const engaged = sessions.filter((session) => session.activeSeconds >= 10 || session.pageviews >= 2).length;
  return Math.round(engaged / sessions.length * 100);
}

function emptyDay(date: string): DailyAnalytics {
  return {
    date,
    pageviews: 0,
    sessions: 0,
    activeSeconds: 0,
    sessionDetails: {},
    visitors: [],
    pages: {},
    pageTitles: {},
    languages: {},
    cities: {},
    devices: {},
    referrers: {},
    hours: Array.from({ length: 24 }, () => 0),
    updatedAt: new Date(0).toISOString(),
  };
}

function increment(counter: Counter, key: string) {
  const safeKey = counter[key] !== undefined || Object.keys(counter).length < MAX_COUNTER_KEYS ? key : "other";
  counter[safeKey] = (counter[safeKey] ?? 0) + 1;
}

async function updateDailyAnalytics(
  payload: AnalyticsTrackPayload,
  hashedVisitor: string,
  now: Date,
  isNewSession: boolean,
  session: StoredSession,
) {
  const analytics = store(ANALYTICS_STORE);
  const { date, hour } = dateParts(now);

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const current = await analytics.getWithMetadata(date, { type: "json", consistency: "strong" }) as {
      data: DailyAnalytics;
      etag?: string;
    } | null;
    const next = current
      ? { ...emptyDay(date), ...structuredClone(current.data) }
      : emptyDay(date);
    const visitors = new Set(next.visitors);

    if (payload.event === "pageview") {
      next.pageviews += 1;
      if (visitors.size < MAX_DAILY_VISITORS) visitors.add(hashedVisitor);
      next.visitors = [...visitors];
      increment(next.pages, payload.path);
      if (payload.pageTitle && parseFilmPath(payload.path)) {
        const pageTitles = next.pageTitles ?? {};
        if (pageTitles[payload.path] || Object.keys(pageTitles).length < MAX_COUNTER_KEYS) {
          pageTitles[payload.path] = payload.pageTitle;
        }
        next.pageTitles = pageTitles;
      }
      increment(next.languages, payload.language);
      increment(next.cities, payload.city);
      increment(next.devices, payload.device);
      increment(next.referrers, payload.referrer);
      next.hours[hour] = (next.hours[hour] ?? 0) + 1;
    }
    if (isNewSession) next.sessions += 1;
    next.activeSeconds += payload.activeSeconds ?? 0;
    if (next.sessionDetails[session.id] || Object.keys(next.sessionDetails).length < MAX_DAILY_VISITORS) {
      next.sessionDetails[session.id] = session;
    }
    next.updatedAt = now.toISOString();

    const result = current?.etag
      ? await analytics.setJSON(date, next, { onlyIfMatch: current.etag })
      : await analytics.setJSON(date, next, { onlyIfNew: true });
    if (result.modified) return;
  }

  throw new Error("Could not update analytics after concurrent writes");
}

async function updateLiveSession(payload: AnalyticsTrackPayload, hashedVisitor: string, now: Date) {
  const live = store(LIVE_STORE);
  const previous = await live.get(hashedVisitor, { type: "json", consistency: "strong" }) as StoredLiveSession | null;
  const previousLastSeen = previous ? new Date(previous.lastSeen).getTime() : 0;
  const isNewSession = !previous || now.getTime() - previousLastSeen >= SESSION_GAP_MS;
  const record: StoredLiveSession = {
    id: hashedVisitor.slice(0, 8),
    firstSeen: isNewSession ? now.toISOString() : previous.firstSeen,
    lastSeen: now.toISOString(),
    path: payload.path,
    language: payload.language,
    city: payload.city,
    device: payload.device,
    referrer: isNewSession ? payload.referrer : previous.referrer,
    pageTitle: payload.pageTitle ?? (isNewSession ? undefined : previous.pageTitle),
    pageviews: (isNewSession ? 0 : previous.pageviews ?? 0) + (payload.event === "pageview" ? 1 : 0),
    sessionStartedAt: isNewSession ? now.toISOString() : previous.sessionStartedAt ?? previous.firstSeen,
    activeSeconds: (isNewSession ? 0 : previous.activeSeconds ?? 0) + (payload.activeSeconds ?? 0),
    entryPath: isNewSession ? payload.path : previous.entryPath ?? previous.path,
    entryLanguage: isNewSession ? payload.language : previous.entryLanguage ?? previous.language,
    entryCity: isNewSession ? payload.city : previous.entryCity ?? previous.city,
    entryDevice: isNewSession ? payload.device : previous.entryDevice ?? previous.device,
    entryReferrer: isNewSession ? payload.referrer : previous.entryReferrer ?? previous.referrer,
    entryPageTitle: isNewSession
      ? payload.pageTitle
      : previous.entryPageTitle ?? previous.pageTitle,
  };
  const storedSession: StoredSession = {
    id: sessionId(hashedVisitor, record.sessionStartedAt),
    startedAt: record.sessionStartedAt,
    lastSeen: record.lastSeen,
    activeSeconds: record.activeSeconds,
    pageviews: record.pageviews,
    path: record.entryPath,
    language: record.entryLanguage,
    city: record.entryCity,
    device: record.entryDevice,
    referrer: record.entryReferrer,
    pageTitle: record.entryPageTitle,
  };
  await live.setJSON(hashedVisitor, record);
  return { isNewSession, session: storedSession };
}

export async function recordAnalytics(payload: AnalyticsTrackPayload) {
  const now = new Date();
  if (payload.event === "booking-click") {
    const analytics = store(ANALYTICS_STORE);
    const { date } = dateParts(now);
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const current = await analytics.getWithMetadata(date, { type: "json", consistency: "strong" }) as {
        data: DailyAnalytics;
        etag?: string;
      } | null;
      const next = current ? { ...emptyDay(date), ...current.data } : emptyDay(date);
      next.bookingClicks = (next.bookingClicks ?? 0) + 1;
      next.updatedAt = now.toISOString();
      const result = current?.etag
        ? await analytics.setJSON(date, next, { onlyIfMatch: current.etag })
        : await analytics.setJSON(date, next, { onlyIfNew: true });
      if (result.modified) return;
    }
    throw new Error("Could not record booking click");
  }
  const hashedVisitor = visitorHash(payload.visitorId);
  const { isNewSession, session } = await updateLiveSession(payload, hashedVisitor, now);
  if (payload.event === "pageview" || isNewSession || (payload.activeSeconds ?? 0) > 0) {
    await updateDailyAnalytics(payload, hashedVisitor, now, isNewSession, session);
  }
}

function mergeCounter(target: Counter, source: Counter) {
  for (const [key, value] of Object.entries(source)) {
    target[key] = (target[key] ?? 0) + value;
  }
}

function breakdown(counter: Counter, label: (key: string) => string, limit = 6): AnalyticsBreakdownItem[] {
  return Object.entries(counter)
    .sort((left, right) => right[1] - left[1])
    .slice(0, limit)
    .map(([key, value]) => ({ key, label: label(key), value }));
}

function groupedBreakdown(counter: Counter, label: (key: string) => string, limit = 6): AnalyticsBreakdownItem[] {
  const grouped: Counter = {};
  for (const [key, value] of Object.entries(counter)) {
    const group = label(key);
    grouped[group] = (grouped[group] ?? 0) + value;
  }
  return breakdown(grouped, (key) => key, limit);
}

function pageLabel(key: string, pageTitles: Record<string, string>) {
  if (key === "/") return "Сеанси";
  if (key === "/repertuar") return "Репертуар";
  if (parseFilmPath(key)) return pageTitles[key] ?? "Інші сторінки фільмів";
  return key;
}

function languageLabel(key: string) {
  if (key === "uk") return "Українська";
  if (key === "en") return "English";
  return key;
}

function cityLabel(key: string) {
  if (key === "warsaw") return "Варшава";
  if (key === "krakow") return "Краків";
  return key;
}

function deviceLabel(key: string) {
  if (key === "mobile") return "Телефон";
  if (key === "tablet") return "Планшет";
  if (key === "desktop") return "Комп’ютер";
  return key;
}

function referrerLabel(key: string) {
  if (key.startsWith("campaign-")) return `Campaign: ${key.slice(9)}`;
  if (key === "direct") return "Прямий перехід";
  if (key === "internal") return "Всередині сайту";
  if (key === "other") return "Інше";
  return key;
}

export async function getAdminAnalytics(): Promise<AdminAnalyticsResponse> {
  const now = new Date();
  const { date: today } = dateParts(now);
  const dates = previousDates(today, 7);
  const analytics = store(ANALYTICS_STORE);
  const daily = await Promise.all(dates.map(async (date) => {
    const value = await analytics.get(date, { type: "json", consistency: "strong" }) as DailyAnalytics | null;
    return value ?? emptyDay(date);
  }));

  const pages: Counter = {};
  const pageTitles: Record<string, string> = {};
  const languages: Counter = {};
  const cities: Counter = {};
  const devices: Counter = {};
  const referrers: Counter = {};
  const allVisitors = new Set<string>();
  for (const day of daily) {
    day.visitors.forEach((visitor) => allVisitors.add(visitor));
    mergeCounter(pages, day.pages);
    Object.assign(pageTitles, day.pageTitles ?? {});
    mergeCounter(languages, day.languages);
    mergeCounter(cities, day.cities);
    mergeCounter(devices, day.devices);
    mergeCounter(referrers, day.referrers);
  }

  const sessionsById = new Map<string, StoredSession>();
  for (const day of daily) {
    for (const session of Object.values(day.sessionDetails ?? {})) {
      const previous = sessionsById.get(session.id);
      if (!previous || session.lastSeen > previous.lastSeen) sessionsById.set(session.id, session);
    }
  }
  const storedSessions = [...sessionsById.values()];
  const todaySessions = storedSessions.filter((session) => dateParts(new Date(session.startedAt)).date === today);
  const entryHours = Array.from({ length: 24 }, () => 0);
  for (const session of storedSessions) {
    const { hour } = dateParts(new Date(session.startedAt));
    if (Number.isInteger(hour) && hour >= 0 && hour < entryHours.length) {
      entryHours[hour] += 1;
    }
  }
  const recentVisits: AnalyticsRecentVisit[] = [...storedSessions]
    .sort((left, right) => right.startedAt.localeCompare(left.startedAt))
    .slice(0, 20)
    .map((session) => ({
      id: session.id,
      startedAt: session.startedAt,
      lastSeen: session.lastSeen,
      pageviews: session.pageviews,
      path: session.path,
      language: session.language,
      city: session.city,
      device: session.device,
      referrer: session.referrer,
      pageTitle: session.pageTitle,
    }));

  const liveStore = store(LIVE_STORE);
  const liveEntries = await liveStore.list();
  const storedLive = (await Promise.all(liveEntries.blobs.slice(0, 1_000).map(async ({ key }) => {
    const value = await liveStore.get(key, { type: "json", consistency: "strong" }) as StoredLiveSession | null;
    return value ? { key, value } : null;
  }))).filter((item): item is { key: string; value: StoredLiveSession } => item !== null);

  const liveCutoff = now.getTime() - LIVE_WINDOW_SECONDS * 1_000;
  const retentionCutoff = now.getTime() - LIVE_RETENTION_MS;
  const active = storedLive
    .map(({ value }) => value)
    .filter((session) => new Date(session.lastSeen).getTime() >= liveCutoff)
    .sort((left, right) => right.lastSeen.localeCompare(left.lastSeen));

  const staleKeys = storedLive
    .filter(({ value }) => new Date(value.lastSeen).getTime() < retentionCutoff)
    .map(({ key }) => key);
  if (staleKeys.length > 0) {
    await Promise.allSettled(staleKeys.map((key) => liveStore.delete(key)));
  }

  const currentDay = daily[daily.length - 1];
  const todayActiveSeconds = todaySessions.reduce((total, session) => total + session.activeSeconds, 0);
  const activeSeconds7d = storedSessions.reduce((total, session) => total + session.activeSeconds, 0);
  const todayDurations = todaySessions.map((session) => session.activeSeconds);
  const durations7d = storedSessions.map((session) => session.activeSeconds);
  return {
    generatedAt: now.toISOString(),
    liveWindowSeconds: LIVE_WINDOW_SECONDS,
    summary: {
      online: active.length,
      bookingClicksToday: currentDay.bookingClicks ?? 0,
      bookingClicks7d: daily.reduce((total, day) => total + (day.bookingClicks ?? 0), 0),
      visitorsToday: currentDay.visitors.length,
      pageviewsToday: currentDay.pageviews,
      visitors7d: allVisitors.size,
      pageviews7d: daily.reduce((total, day) => total + day.pageviews, 0),
      sessionsToday: todaySessions.length,
      sessions7d: storedSessions.length,
      averageTimeTodaySeconds: todaySessions.length > 0
        ? Math.round(todayActiveSeconds / todaySessions.length)
        : 0,
      averageTime7dSeconds: storedSessions.length > 0 ? Math.round(activeSeconds7d / storedSessions.length) : 0,
      medianTimeTodaySeconds: median(todayDurations),
      medianTime7dSeconds: median(durations7d),
      engagedSessionsTodayPercent: engagedPercent(todaySessions),
      engagedSessions7dPercent: engagedPercent(storedSessions),
    },
    trend: daily.map((day) => ({
      date: day.date,
      pageviews: day.pageviews,
      visitors: day.visitors.length,
    })),
    breakdowns: {
      pages: groupedBreakdown(pages, (key) => pageLabel(key, pageTitles)),
      languages: breakdown(languages, languageLabel),
      cities: breakdown(cities, cityLabel),
      devices: breakdown(devices, deviceLabel),
      referrers: breakdown(referrers, referrerLabel),
      hours: entryHours.map((value, hour) => ({
        key: String(hour),
        label: `${String(hour).padStart(2, "0")}:00`,
        value,
      })),
    },
    live: active,
    recentVisits,
  };
}

export async function getQuarterlyAnalytics(year: number, quarter: number): Promise<QuarterlyAnalyticsReport> {
  const now = new Date();
  const { date: today } = dateParts(now);
  const startMonth = (quarter - 1) * 3;
  const quarterStart = new Date(Date.UTC(year, startMonth, 1, 12)).toISOString().slice(0, 10);
  const quarterEnd = new Date(Date.UTC(year, startMonth + 3, 0, 12)).toISOString().slice(0, 10);
  const endDate = quarterEnd < today ? quarterEnd : today;
  const dates = datesBetween(quarterStart, endDate);
  const analytics = store(ANALYTICS_STORE);
  const daily: DailyAnalytics[] = [];

  for (let index = 0; index < dates.length; index += 20) {
    const batch = dates.slice(index, index + 20);
    const values = await Promise.all(batch.map(async (date) => {
      const value = await analytics.get(date, { type: "json", consistency: "strong" }) as DailyAnalytics | null;
      return value ?? emptyDay(date);
    }));
    daily.push(...values);
  }

  const pages: Counter = {};
  const pageTitles: Record<string, string> = {};
  const languages: Counter = {};
  const cities: Counter = {};
  const devices: Counter = {};
  const referrers: Counter = {};
  const hourTotals = Array.from({ length: 24 }, () => 0);
  const visitors = new Set<string>();
  const sessionsById = new Map<string, StoredSession>();

  for (const day of daily) {
    day.visitors.forEach((visitor) => visitors.add(visitor));
    mergeCounter(pages, day.pages);
    Object.assign(pageTitles, day.pageTitles ?? {});
    mergeCounter(languages, day.languages);
    mergeCounter(cities, day.cities);
    mergeCounter(devices, day.devices);
    mergeCounter(referrers, day.referrers);
    day.hours.forEach((value, hour) => {
      hourTotals[hour] = (hourTotals[hour] ?? 0) + value;
    });
    for (const session of Object.values(day.sessionDetails ?? {})) {
      const previous = sessionsById.get(session.id);
      if (!previous || session.lastSeen > previous.lastSeen) sessionsById.set(session.id, session);
    }
  }

  const sessions = [...sessionsById.values()];
  const activeSeconds = daily.reduce((total, day) => total + day.activeSeconds, 0);
  const sessionActiveSeconds = sessions.reduce((total, session) => total + session.activeSeconds, 0);
  const unlimited = Number.MAX_SAFE_INTEGER;

  return {
    generatedAt: now.toISOString(),
    year,
    quarter,
    startDate: quarterStart,
    endDate,
    summary: {
      visitors: visitors.size,
      bookingClicks: daily.reduce((total, day) => total + (day.bookingClicks ?? 0), 0),
      pageviews: daily.reduce((total, day) => total + day.pageviews, 0),
      sessions: sessions.length,
      activeSeconds,
      averageSessionSeconds: sessions.length > 0 ? Math.round(sessionActiveSeconds / sessions.length) : 0,
      medianSessionSeconds: median(sessions.map((session) => session.activeSeconds)),
      engagedSessionsPercent: engagedPercent(sessions),
    },
    daily: daily.map((day) => ({
      date: day.date,
      visitors: day.visitors.length,
      pageviews: day.pageviews,
      sessions: day.sessions,
      activeSeconds: day.activeSeconds,
    })),
    breakdowns: {
      pages: groupedBreakdown(pages, (key) => pageLabel(key, pageTitles), unlimited),
      languages: breakdown(languages, languageLabel, unlimited),
      cities: breakdown(cities, cityLabel, unlimited),
      devices: breakdown(devices, deviceLabel, unlimited),
      referrers: breakdown(referrers, referrerLabel, unlimited),
      hours: hourTotals.map((value, hour) => ({
        key: String(hour).padStart(2, "0"),
        label: `${String(hour).padStart(2, "0")}:00`,
        value,
      })).filter((item) => item.value > 0),
    },
  };
}

export function isAdminTokenValid(authorization: string | null) {
  const expected = process.env.CINEDAY_ADMIN_TOKEN;
  const actual = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!expected || !actual) return false;
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
}

export function isAdminConfigured() {
  return Boolean(process.env.CINEDAY_ADMIN_TOKEN);
}

function isAudienceLanguage(value: unknown): value is AudienceLanguage {
  return value === "uk" || value === "en";
}

function isCity(value: unknown): value is CityId {
  return value === "warsaw" || value === "krakow";
}

function isDevice(value: unknown): value is AnalyticsDevice {
  return value === "mobile" || value === "tablet" || value === "desktop";
}

export function parseAnalyticsPayload(value: unknown): AnalyticsTrackPayload | null {
  if (!value || typeof value !== "object") return null;
  const payload = value as Partial<AnalyticsTrackPayload>;
  const visitorIsValid = typeof payload.visitorId === "string"
    && /^[a-z0-9-]{16,80}$/i.test(payload.visitorId);
  const path = typeof payload.path === "string" && isTrackablePath(payload.path) ? payload.path : null;
  const referrer = typeof payload.referrer === "string"
    && /^(direct|internal|[a-z0-9.-]{1,120})$/i.test(payload.referrer)
    ? payload.referrer.toLowerCase()
    : "direct";
  const activeSeconds = typeof payload.activeSeconds === "number"
    && Number.isFinite(payload.activeSeconds)
    && payload.activeSeconds >= 0
    && payload.activeSeconds <= 30
    ? Math.round(payload.activeSeconds)
    : 0;
  const pageTitle = typeof payload.pageTitle === "string"
    ? [...payload.pageTitle.normalize("NFKC")]
        .filter((character) => {
          const code = character.codePointAt(0) ?? 0;
          return code >= 32 && code !== 127;
        })
        .join("")
        .trim()
        .slice(0, 160)
    : "";

  if (
    (payload.event !== "pageview" && payload.event !== "heartbeat" && payload.event !== "booking-click")
    || !visitorIsValid
    || !path
    || !isAudienceLanguage(payload.language)
    || !isCity(payload.city)
    || !isDevice(payload.device)
  ) return null;

  return {
    event: payload.event,
    visitorId: payload.visitorId!,
    path,
    language: payload.language,
    city: payload.city,
    device: payload.device,
    referrer,
    ...(pageTitle ? { pageTitle } : {}),
    activeSeconds,
  };
}
