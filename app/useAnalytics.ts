import { useEffect } from "react";
import { campaignSource } from "./acquisition";
import type { AnalyticsDevice, AnalyticsTrackPayload } from "./analytics-types";
import type { AudienceLanguage, CityId } from "./schedule-types";

const VISITOR_STORAGE_KEY = "cineday:anonymous-visitor:v1";
const PRIVATE_SESSION_KEY = "cineday:anonymous-session:v1";
const ANALYTICS_ENDPOINT = "/api/pulse";
const HEARTBEAT_INTERVAL_MS = 15_000;
const MAX_HEARTBEAT_SECONDS = 30;

function randomVisitorId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function visitorId() {
  const privacyMode = navigator.doNotTrack === "1"
    || Boolean((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl);
  const storage = privacyMode ? window.sessionStorage : window.localStorage;
  const key = privacyMode ? PRIVATE_SESSION_KEY : VISITOR_STORAGE_KEY;
  const existing = storage.getItem(key);
  if (existing) return existing;
  const created = randomVisitorId();
  storage.setItem(key, created);
  return created;
}

function deviceType(): AnalyticsDevice {
  if (window.innerWidth < 700) return "mobile";
  if (window.innerWidth < 1100) return "tablet";
  return "desktop";
}

function referrerHost() {
  const campaign = campaignSource(window.location.search);
  if (campaign) {
    try { window.sessionStorage.setItem("cineday:entry-campaign:v1", campaign); } catch { /* storage unavailable */ }
    return campaign;
  }
  try {
    const saved = window.sessionStorage.getItem("cineday:entry-campaign:v1");
    if (saved && /^campaign-[a-z0-9][a-z0-9-]{0,39}$/.test(saved)) return saved;
  } catch { /* storage unavailable */ }
  if (!document.referrer) return "direct";
  try {
    const host = new URL(document.referrer).hostname.toLowerCase();
    return host === window.location.hostname.toLowerCase() ? "internal" : host;
  } catch {
    return "direct";
  }
}

function sendAnalytics(payload: AnalyticsTrackPayload) {
  const body = JSON.stringify(payload);
  if (document.visibilityState === "hidden" && typeof navigator.sendBeacon === "function") {
    const accepted = navigator.sendBeacon(
      ANALYTICS_ENDPOINT,
      new Blob([body], { type: "application/json" }),
    );
    if (accepted) return;
  }
  void fetch(ANALYTICS_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}

export function useAnalytics({
  path,
  language,
  city,
  pageTitle,
  enabled = true,
}: {
  path: string;
  language: AudienceLanguage;
  city: CityId;
  pageTitle?: string;
  enabled?: boolean;
}) {
  useEffect(() => {
    if (!enabled || path === "/admin") return;

    const id = visitorId();
    const basePayload = (): Omit<AnalyticsTrackPayload, "event"> => ({
      visitorId: id,
      path,
      language,
      city,
      device: deviceType(),
      referrer: referrerHost(),
      ...(pageTitle ? { pageTitle } : {}),
    });

    sendAnalytics({ event: "pageview", ...basePayload() });

    const bookingClick = (event: MouseEvent) => {
      if (event.type === "auxclick" && event.button !== 1) return;
      const target = event.target;
      if (!(target instanceof Element) || !target.closest("a[data-booking-link]")) return;
      sendAnalytics({ event: "booking-click", ...basePayload() });
    };
    document.addEventListener("click", bookingClick);
    document.addEventListener("auxclick", bookingClick);

    let activeSince = document.visibilityState === "visible" ? performance.now() : null;
    const heartbeat = (includePresence = false) => {
      if (activeSince === null) {
        if (includePresence && document.visibilityState === "visible") {
          sendAnalytics({ event: "heartbeat", activeSeconds: 0, ...basePayload() });
          activeSince = performance.now();
        }
        return;
      }
      const now = performance.now();
      const activeSeconds = Math.min(MAX_HEARTBEAT_SECONDS, Math.max(0, Math.round((now - activeSince) / 1_000)));
      if (activeSeconds > 0 || includePresence) {
        sendAnalytics({ event: "heartbeat", activeSeconds, ...basePayload() });
      }
      activeSince = document.visibilityState === "visible" ? now : null;
    };
    const visibilityChanged = () => {
      if (document.visibilityState === "hidden") heartbeat();
      else heartbeat(true);
    };
    const pageHidden = () => heartbeat();
    const interval = window.setInterval(() => heartbeat(), HEARTBEAT_INTERVAL_MS);
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("pagehide", pageHidden);

    return () => {
      document.removeEventListener("click", bookingClick);
      document.removeEventListener("auxclick", bookingClick);
      heartbeat();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("pagehide", pageHidden);
    };
  }, [city, enabled, language, pageTitle, path]);
}
