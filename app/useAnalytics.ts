import { useEffect } from "react";
import type { AnalyticsDevice, AnalyticsTrackPayload } from "./analytics-types";
import type { AudienceLanguage, CityId } from "./schedule-types";

const VISITOR_STORAGE_KEY = "cineday:anonymous-visitor:v1";
const HEARTBEAT_INTERVAL_MS = 15_000;
const MAX_HEARTBEAT_SECONDS = 30;

function randomVisitorId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function visitorId() {
  const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
  if (existing) return existing;
  const created = randomVisitorId();
  window.localStorage.setItem(VISITOR_STORAGE_KEY, created);
  return created;
}

function deviceType(): AnalyticsDevice {
  if (window.innerWidth < 700) return "mobile";
  if (window.innerWidth < 1100) return "tablet";
  return "desktop";
}

function referrerHost() {
  if (!document.referrer) return "direct";
  try {
    const host = new URL(document.referrer).hostname.toLowerCase();
    return host === window.location.hostname.toLowerCase() ? "internal" : host;
  } catch {
    return "direct";
  }
}

function sendAnalytics(payload: AnalyticsTrackPayload) {
  void fetch("/api/analytics/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => undefined);
}

export function useAnalytics({
  path,
  language,
  city,
}: {
  path: string;
  language: AudienceLanguage;
  city: CityId;
}) {
  useEffect(() => {
    if (path === "/admin" || navigator.doNotTrack === "1") return;

    const id = visitorId();
    const basePayload = (): Omit<AnalyticsTrackPayload, "event"> => ({
      visitorId: id,
      path,
      language,
      city,
      device: deviceType(),
      referrer: referrerHost(),
    });

    sendAnalytics({ event: "pageview", ...basePayload() });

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
      heartbeat();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("pagehide", pageHidden);
    };
  }, [city, language, path]);
}
