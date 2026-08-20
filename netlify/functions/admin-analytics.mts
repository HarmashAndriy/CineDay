import type { Config } from "@netlify/functions";
import { getAdminAnalytics, isAdminConfigured, isAdminTokenValid } from "../../server/analytics-store";

const jsonHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, private",
};

export default async function adminAnalytics(request: Request) {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...jsonHeaders, Allow: "GET" },
    });
  }
  if (!isAdminConfigured()) {
    return new Response(JSON.stringify({
      error: "Адмін-панель ще не активована.",
      code: "not_configured",
    }), { status: 503, headers: jsonHeaders });
  }
  if (!isAdminTokenValid(request.headers.get("authorization"))) {
    return new Response(JSON.stringify({ error: "Неправильний пароль." }), { status: 401, headers: jsonHeaders });
  }

  try {
    const analytics = await getAdminAnalytics();
    return new Response(JSON.stringify(analytics), { status: 200, headers: jsonHeaders });
  } catch {
    return new Response(JSON.stringify({ error: "Не вдалося завантажити статистику." }), {
      status: 503,
      headers: jsonHeaders,
    });
  }
}

export const config: Config = {
  path: "/api/admin/analytics",
  rateLimit: {
    windowLimit: 40,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
