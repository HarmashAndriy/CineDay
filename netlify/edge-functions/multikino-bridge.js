/* global Netlify */

const MULTIKINO_API = "https://www.multikino.pl/api/microservice";
const MULTIKINO_ORIGIN = "https://www.multikino.pl";
const CINEMA_IDS = ["0052", "0024", "0040", "0025", "0013"];
const DAY_MS = 86_400_000;
const MAX_DAYS = 14;
const CONCURRENCY = 6;

const BROWSER_HEADERS = {
  "Accept-Language": "pl-PL,pl;q=0.9,en;q=0.8",
  Origin: MULTIKINO_ORIGIN,
  Referer: `${MULTIKINO_ORIGIN}/`,
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function warsawIsoDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addIsoDays(value, days) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day) + days * DAY_MS).toISOString().slice(0, 10);
}

function validDates(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_DAYS) return false;
  const allowed = new Set(Array.from({ length: MAX_DAYS + 1 }, (_, day) => addIsoDays(warsawIsoDate(), day)));
  return value.every((date) => typeof date === "string" && allowed.has(date));
}

function cookiesFrom(response) {
  const values = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : (response.headers.get("set-cookie") ?? "").split(/,(?=\s*[\w-]+=)/);

  return values
    .map((value) => value.split(";", 1)[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

function toHex(bytes) {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function validSignature(request, body, secret) {
  const timestamp = request.headers.get("x-cineday-timestamp") ?? "";
  const signature = request.headers.get("x-cineday-signature") ?? "";
  const timestampNumber = Number(timestamp);
  if (!Number.isFinite(timestampNumber) || Math.abs(Date.now() - timestampNumber) > 60_000) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expected = toHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`)));
  return constantTimeEqual(signature, expected);
}

async function settleJobs(jobs) {
  const results = new Array(jobs.length);
  let nextJob = 0;

  async function worker() {
    while (nextJob < jobs.length) {
      const index = nextJob++;
      try {
        results[index] = { status: "fulfilled", value: await jobs[index]() };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, () => worker()));
  return results;
}

export default async function handler(request) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const expectedToken = Netlify.env.get("CINEDAY_ADMIN_TOKEN");
  if (!expectedToken) return json({ error: "Bridge is not configured" }, 503);

  const body = await request.text();
  if (!await validSignature(request, body, expectedToken)) return json({ error: "Unauthorized" }, 401);
  let input;
  try {
    input = JSON.parse(body);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  if (!validDates(input?.dates)) return json({ error: "Invalid dates" }, 400);

  const authResponse = await fetch(`${MULTIKINO_API}/auth/token`, {
    method: "POST",
    headers: { Accept: "application/json", ...BROWSER_HEADERS },
  });
  if (!authResponse.ok) {
    console.warn("Multikino edge auth failed", authResponse.status);
    return json({ error: "Multikino authorization failed" }, 502);
  }

  const cookie = cookiesFrom(authResponse);
  if (!cookie.includes("microservicesToken=")) {
    console.warn("Multikino edge auth returned no session");
    return json({ error: "Multikino authorization failed" }, 502);
  }

  const jobs = input.dates.flatMap((date) => CINEMA_IDS.map((cinemaId) => async () => {
    const query = new URLSearchParams({
      showingDate: date,
      minEmbargoLevel: "2",
      includesSession: "true",
      includeSessionAttributes: "true",
    });
    const response = await fetch(`${MULTIKINO_API}/showings/cinemas/${cinemaId}/films?${query}`, {
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...BROWSER_HEADERS,
        Cookie: cookie,
      },
    });
    if (!response.ok) throw new Error(`Showings failed with ${response.status}`);
    return { cinemaId, date, data: await response.json() };
  }));

  const settled = await settleJobs(jobs);
  const results = settled
    .filter((result) => result.status === "fulfilled")
    .map((result) => result.value);
  const failures = settled.length - results.length;
  if (failures > 0) console.warn("Multikino edge showtime failures", failures);

  return json({ results, total: jobs.length });
}

export const config = {
  path: "/api/internal/multikino",
  rateLimit: {
    windowLimit: 20,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
