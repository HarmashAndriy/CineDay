import type { AudienceLanguage, CityId } from "./schedule-types";

export type AnalyticsDevice = "mobile" | "tablet" | "desktop";
export type AnalyticsEvent = "pageview" | "heartbeat" | "booking-click";

export type AnalyticsTrackPayload = {
  event: AnalyticsEvent;
  visitorId: string;
  path: string;
  language: AudienceLanguage;
  city: CityId;
  device: AnalyticsDevice;
  referrer: string;
  pageTitle?: string;
  activeSeconds?: number;
};

export type AnalyticsBreakdownItem = {
  key: string;
  label: string;
  value: number;
};

export type AnalyticsTrendDay = {
  date: string;
  pageviews: number;
  visitors: number;
};

export type AnalyticsLiveSession = {
  id: string;
  firstSeen: string;
  lastSeen: string;
  path: string;
  language: AudienceLanguage;
  city: CityId;
  device: AnalyticsDevice;
  referrer: string;
  pageTitle?: string;
};

export type AnalyticsRecentVisit = {
  id: string;
  startedAt: string;
  lastSeen: string;
  pageviews: number;
  path?: string;
  language?: AudienceLanguage;
  city?: CityId;
  device?: AnalyticsDevice;
  referrer?: string;
  pageTitle?: string;
};

export type QuarterlyAnalyticsDay = {
  date: string;
  visitors: number;
  pageviews: number;
  sessions: number;
  activeSeconds: number;
};

export type QuarterlyAnalyticsReport = {
  generatedAt: string;
  year: number;
  quarter: number;
  startDate: string;
  endDate: string;
  summary: {
    bookingClicks: number;
    visitors: number;
    pageviews: number;
    sessions: number;
    activeSeconds: number;
    averageSessionSeconds: number;
    medianSessionSeconds: number;
    engagedSessionsPercent: number;
  };
  daily: QuarterlyAnalyticsDay[];
  breakdowns: {
    pages: AnalyticsBreakdownItem[];
    languages: AnalyticsBreakdownItem[];
    cities: AnalyticsBreakdownItem[];
    devices: AnalyticsBreakdownItem[];
    referrers: AnalyticsBreakdownItem[];
    hours: AnalyticsBreakdownItem[];
  };
};

export type AdminAnalyticsResponse = {
  generatedAt: string;
  liveWindowSeconds: number;
  summary: {
    bookingClicksToday: number;
    bookingClicks7d: number;
    online: number;
    visitorsToday: number;
    pageviewsToday: number;
    visitors7d: number;
    pageviews7d: number;
    sessionsToday: number;
    sessions7d: number;
    averageTimeTodaySeconds: number;
    averageTime7dSeconds: number;
    medianTimeTodaySeconds: number;
    medianTime7dSeconds: number;
    engagedSessionsTodayPercent: number;
    engagedSessions7dPercent: number;
  };
  trend: AnalyticsTrendDay[];
  breakdowns: {
    pages: AnalyticsBreakdownItem[];
    languages: AnalyticsBreakdownItem[];
    cities: AnalyticsBreakdownItem[];
    devices: AnalyticsBreakdownItem[];
    referrers: AnalyticsBreakdownItem[];
    hours: AnalyticsBreakdownItem[];
  };
  live: AnalyticsLiveSession[];
  recentVisits: AnalyticsRecentVisit[];
};
