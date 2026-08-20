import type { Config } from "@netlify/functions";
import { getQuarterlyAnalytics, isAdminConfigured, isAdminTokenValid } from "../../server/analytics-store";
import { buildQuarterlyAnalyticsXlsx } from "../../server/analytics-xlsx";

const jsonHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, private",
};

function currentQuarter() {
  const now = new Date();
  return { year: now.getUTCFullYear(), quarter: Math.floor(now.getUTCMonth() / 3) + 1 };
}

export default async function adminAnalyticsExport(request: Request) {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...jsonHeaders, Allow: "GET" },
    });
  }
  if (!isAdminConfigured()) {
    return new Response(JSON.stringify({ error: "Адмін-панель ще не активована." }), {
      status: 503,
      headers: jsonHeaders,
    });
  }
  if (!isAdminTokenValid(request.headers.get("authorization"))) {
    return new Response(JSON.stringify({ error: "Неправильний пароль." }), {
      status: 401,
      headers: jsonHeaders,
    });
  }

  const url = new URL(request.url);
  const year = Number(url.searchParams.get("year"));
  const quarter = Number(url.searchParams.get("quarter"));
  const current = currentQuarter();
  const isFuture = year > current.year || (year === current.year && quarter > current.quarter);
  if (!Number.isInteger(year) || year < 2025 || year > current.year || !Number.isInteger(quarter) || quarter < 1 || quarter > 4 || isFuture) {
    return new Response(JSON.stringify({ error: "Неправильно обраний квартал." }), {
      status: 400,
      headers: jsonHeaders,
    });
  }

  try {
    const report = await getQuarterlyAnalytics(year, quarter);
    const workbook = buildQuarterlyAnalyticsXlsx(report);
    return new Response(workbook, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="CineDay-analytics-${year}-Q${quarter}.xlsx"`,
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(JSON.stringify({ error: "Не вдалося сформувати квартальний звіт." }), {
      status: 503,
      headers: jsonHeaders,
    });
  }
}

export const config: Config = {
  path: "/api/admin/analytics/export",
  rateLimit: {
    windowLimit: 8,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
