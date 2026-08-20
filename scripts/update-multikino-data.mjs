import { writeFile } from "node:fs/promises";

const MULTIKINO_API = "https://www.multikino.pl/api/microservice";
const MULTIKINO_ORIGIN = "https://www.multikino.pl";
const CINEMA_IDS = ["0052", "0024", "0040", "0025", "0013"];
const DAY_MS = 86_400_000;
const DAYS_AHEAD = 14;
const CONCURRENCY = 6;

const BROWSER_HEADERS = {
  "Accept-Language": "pl-PL,pl;q=0.9,en;q=0.8",
  Origin: MULTIKINO_ORIGIN,
  Referer: `${MULTIKINO_ORIGIN}/`,
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36",
};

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

function cookiesFrom(response) {
  const values = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : (response.headers.get("set-cookie") ?? "").split(/,(?=\s*[\w-]+=)/);

  return values
    .map((value) => value.split(";", 1)[0]?.trim())
    .filter(Boolean)
    .join("; ");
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

function compactAttribute(attribute) {
  return {
    name: attribute?.name,
    shortName: attribute?.shortName,
    value: attribute?.value,
    description: attribute?.description,
    attributeType: attribute?.attributeType,
  };
}

function compactGenre(genre) {
  if (typeof genre === "string") return genre;
  return {
    name: genre?.name,
    displayName: genre?.displayName,
    value: genre?.value,
  };
}

function compactResponse(data) {
  return {
    result: (data.result ?? []).map((film) => ({
      filmId: film.filmId,
      filmTitle: film.filmTitle,
      runningTime: film.runningTime,
      posterImageSrc: film.posterImageSrc,
      releaseYear: film.releaseYear,
      releaseDate: film.releaseDate,
      genres: (film.genres ?? []).map(compactGenre),
      showingGroups: (film.showingGroups ?? []).map((group) => ({
        sessions: (group.sessions ?? []).map((session) => ({
          sessionId: session.sessionId,
          bookingUrl: session.bookingUrl,
          startTime: session.startTime,
          showTimeWithTimeZone: session.showTimeWithTimeZone,
          isSoldOut: session.isSoldOut,
          isBookingAvailable: session.isBookingAvailable,
          attributes: (session.attributes ?? []).map(compactAttribute),
        })),
      })),
    })),
    responseCode: data.responseCode,
  };
}

const outputPath = process.argv[2];
if (!outputPath) throw new Error("Output path is required");

const authResponse = await fetch(`${MULTIKINO_API}/auth/token`, {
  method: "POST",
  headers: { Accept: "application/json", ...BROWSER_HEADERS },
  signal: AbortSignal.timeout(20_000),
});
if (!authResponse.ok) throw new Error(`Multikino authorization failed with ${authResponse.status}`);

const cookie = cookiesFrom(authResponse);
if (!cookie.includes("microservicesToken=")) throw new Error("Multikino did not return an anonymous session");

const today = warsawIsoDate();
const dates = Array.from({ length: DAYS_AHEAD + 1 }, (_, day) => addIsoDays(today, day));
const jobs = dates.flatMap((date) => CINEMA_IDS.map((cinemaId) => async () => {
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
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`${cinemaId} ${date} failed with ${response.status}`);
  return { cinemaId, date, data: compactResponse(await response.json()) };
}));

const settled = await settleJobs(jobs);
const results = settled
  .filter((result) => result.status === "fulfilled")
  .map((result) => result.value)
  .sort((left, right) => left.date.localeCompare(right.date) || left.cinemaId.localeCompare(right.cinemaId));

if (results.length < Math.ceil(jobs.length * 0.8)) {
  const failures = settled
    .filter((result) => result.status === "rejected")
    .slice(0, 5)
    .map((result) => result.reason instanceof Error ? result.reason.message : "Unknown error");
  throw new Error(`Only ${results.length}/${jobs.length} Multikino requests succeeded: ${failures.join("; ")}`);
}

await writeFile(outputPath, `${JSON.stringify({ results, total: jobs.length }, null, 2)}\n`, "utf8");
console.log(`Saved ${results.length}/${jobs.length} Multikino responses`);
