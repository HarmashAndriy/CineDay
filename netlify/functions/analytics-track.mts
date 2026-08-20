import type { Config } from "@netlify/functions";
import { parseAnalyticsPayload, recordAnalytics } from "../../server/analytics-store";

const jsonHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

export default async function analyticsTrack(request: Request) {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...jsonHeaders, Allow: "POST" },
    });
  }

  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: jsonHeaders });
  }
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return new Response(JSON.stringify({ error: "Expected JSON" }), { status: 415, headers: jsonHeaders });
  }

  try {
    const payload = parseAnalyticsPayload(await request.json());
    if (!payload) {
      return new Response(JSON.stringify({ error: "Invalid analytics event" }), { status: 400, headers: jsonHeaders });
    }
    await recordAnalytics(payload);
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(JSON.stringify({ error: "Analytics is temporarily unavailable" }), {
      status: 503,
      headers: jsonHeaders,
    });
  }
}

export const config: Config = {
  path: ["/api/pulse", "/api/analytics/track"],
  rateLimit: {
    windowLimit: 120,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
