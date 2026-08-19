import type {
  AudienceLanguage,
  CinemaScreening,
  CityId,
  LanguageType,
  Movie,
  ProviderStatus,
  ScheduleResponse,
  Showtime,
} from "../app/schedule-types";

const CINEMA_CITY_API = "https://www.cinema-city.pl/pl/data-api-service/v1/quickbook/10103";
const CINEMA_CITY_ORIGIN = "https://www.cinema-city.pl";
const MULTIKINO_API = "https://www.multikino.pl/api/microservice";
const MULTIKINO_ORIGIN = "https://www.multikino.pl";
const WIKIDATA_API = "https://www.wikidata.org/w/api.php";
const CACHE_TTL_MS = 2 * 60 * 1000;
const TITLE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const UPSTREAM_CONCURRENCY = 16;
const REPERTOIRE_DAYS_AHEAD = 14;

const UKRAINIAN_TITLE_OVERRIDES: Record<string, string> = {
  "finding dory": "У пошуках Дорі",
  "finding nemo": "У пошуках Немо",
  "minions & monsters": "Посіпаки й монстри",
  moana: "Моана",
  "one night only": "Тільки одна ніч",
  "paw patrol: the dino movie": "Щенячий патруль: Динофільм",
  "spider-man: brand new day": "Людина-павук: Абсолютно новий день",
  "the end of oak street": "Кінець Дубової вулиці",
  "the odyssey": "Одіссея",
  "toy story 5": "Історія іграшок 5",
  "wall-e": "ВОЛЛ-І",
};

const ENGLISH_TITLE_OVERRIDES: Record<string, string> = {
  "koniec ulicy dębowej": "The End of Oak Street",
  "кінець дубової вулиці": "The End of Oak Street",
  "людина-павук: абсолютно новий день": "Spider-Man: Brand New Day",
  "odyseja": "The Odyssey",
  "одіссея": "The Odyssey",
  "pejzaż w kolorze sepii": "A Pale View of Hills",
  "psi patrol i dinozaury": "PAW Patrol: The Dino Movie",
  "spider-man: całkiem nowy dzień": "Spider-Man: Brand New Day",
  "тільки одна ніч": "One Night Only",
  "tylko jedna noc": "One Night Only",
  "щенячий патруль: динофільм": "PAW Patrol: The Dino Movie",
};

const MULTIKINO_NON_ENGLISH_ORIGINAL_IDS = new Set([
  "HO00002838", // A Pale View of Hills — Japanese audio with Polish subtitles.
]);

type Cinema = {
  id: string;
  name: string;
  shortName: string;
  address: string;
};

const CINEMA_CITY_CINEMAS: Record<CityId, Cinema[]> = {
  warsaw: [
    { id: "1074", name: "Cinema City Arkadia", shortName: "Arkadia", address: "al. Jana Pawła II 82" },
    { id: "1061", name: "Cinema City Bemowo", shortName: "Bemowo", address: "ul. Powstańców Śląskich 126a" },
    { id: "1096", name: "Cinema City Galeria Północna", shortName: "Galeria Północna", address: "ul. Światowida 17" },
    { id: "1069", name: "Cinema City Janki", shortName: "Janki", address: "ul. Mszczonowska 3" },
    { id: "1070", name: "Cinema City Mokotów", shortName: "Mokotów", address: "ul. Wołoska 12" },
    { id: "1068", name: "Cinema City Promenada", shortName: "Promenada", address: "ul. Ostrobramska 75c" },
    { id: "1060", name: "Cinema City Sadyba", shortName: "Sadyba", address: "ul. Powsińska 31" },
  ],
  krakow: [
    { id: "1090", name: "Cinema City Bonarka", shortName: "Bonarka", address: "ul. Kamieńskiego 11" },
    { id: "1076", name: "Cinema City Galeria Kazimierz", shortName: "Galeria Kazimierz", address: "ul. Podgórska 34" },
    { id: "1064", name: "Cinema City Zakopianka", shortName: "Zakopianka", address: "ul. Zakopiańska 62" },
  ],
};

const MULTIKINO_CINEMAS: Record<CityId, Cinema[]> = {
  warsaw: [
    { id: "0052", name: "Multikino G City Reduta", shortName: "Reduta", address: "al. Jerozolimskie 148" },
    { id: "0024", name: "Multikino G City Targówek", shortName: "Targówek", address: "ul. Głębocka 15" },
    { id: "0040", name: "Multikino Młociny", shortName: "Młociny", address: "ul. Zgrupowania AK „Kampinos” 15" },
    { id: "0025", name: "Multikino Wola Park", shortName: "Wola Park", address: "ul. Górczewska 124" },
    { id: "0013", name: "Multikino Złote Tarasy", shortName: "Złote Tarasy", address: "ul. Złota 59" },
  ],
  krakow: [],
};

const GENRES: Record<string, Record<AudienceLanguage, string>> = {
  action: { uk: "Екшн", en: "Action" },
  adventure: { uk: "Пригоди", en: "Adventure" },
  animation: { uk: "Анімація", en: "Animation" },
  comedy: { uk: "Комедія", en: "Comedy" },
  drama: { uk: "Драма", en: "Drama" },
  family: { uk: "Сімейний", en: "Family" },
  fantasy: { uk: "Фентезі", en: "Fantasy" },
  history: { uk: "Історичний", en: "History" },
  horror: { uk: "Жахи", en: "Horror" },
  musical: { uk: "Мюзикл", en: "Musical" },
  mystery: { uk: "Детектив", en: "Mystery" },
  romance: { uk: "Романтика", en: "Romance" },
  "sci-fi": { uk: "Фантастика", en: "Sci-Fi" },
  thriller: { uk: "Трилер", en: "Thriller" },
};

type CinemaCityFilm = {
  id: string;
  name: string;
  length?: number | null;
  posterLink?: string | null;
  releaseYear?: number | null;
  attributeIds?: string[];
};

type CinemaCityEvent = {
  id: string;
  filmId: string;
  cinemaId: string;
  eventDateTime: string;
  attributeIds?: string[];
  languages?: {
    original?: string[];
    dubbed?: string[];
    voiceover?: string[];
    subtitles?: string[];
  };
  bookingLink?: string | null;
  bookingRouterLaunchLink?: string | null;
  soldOut?: boolean;
  compositeBookingLink?: {
    blockOnlineSales?: boolean;
  };
};

type CinemaCityResponse = {
  body?: {
    films?: CinemaCityFilm[];
    events?: CinemaCityEvent[];
  };
};

type MultikinoAttribute = {
  name?: string;
  shortName?: string;
  value?: string;
  description?: string;
  attributeType?: string;
};

type MultikinoSession = {
  sessionId: string;
  bookingUrl?: string | null;
  startTime: string;
  showTimeWithTimeZone?: string;
  isSoldOut?: boolean;
  isBookingAvailable?: boolean;
  attributes?: MultikinoAttribute[];
};

type MultikinoFilm = {
  filmId: string;
  filmTitle: string;
  runningTime?: number | null;
  posterImageSrc?: string | null;
  releaseYear?: number | null;
  releaseDate?: string | null;
  genres?: unknown[];
  showingGroups?: Array<{
    sessions?: MultikinoSession[];
  }>;
};

type MultikinoResponse = {
  result?: MultikinoFilm[] | null;
  responseCode?: number;
};

type RawShowing = {
  provider: "Cinema City" | "Multikino";
  filmId: string;
  title: string;
  posterUrl?: string;
  genre: string;
  releaseYear?: number | null;
  runtimeMinutes?: number | null;
  cinema: Cinema;
  languageType: LanguageType;
  showtime: Showtime;
};

type ProviderBatch = {
  rows: RawShowing[];
  status: ProviderStatus;
};

type CacheEntry = {
  expiresAt: number;
  value: ScheduleResponse;
};

type WikidataResponse = {
  search?: Array<{
    label?: string;
    description?: string;
  }>;
};

const scheduleCache = new Map<string, CacheEntry>();
const titleCache = new Map<string, { expiresAt: number; value: string | null }>();

export class InvalidScheduleDateError extends Error {}
export class InvalidScheduleLanguageError extends Error {}
export class InvalidScheduleCityError extends Error {}

export function parseAudienceLanguage(value: string | null | undefined): AudienceLanguage {
  if (!value || value === "uk") return "uk";
  if (value === "en") return "en";
  throw new InvalidScheduleLanguageError("Unsupported schedule language");
}

export function parseCity(value: string | null | undefined): CityId {
  if (!value || value === "warsaw") return "warsaw";
  if (value === "krakow") return "krakow";
  throw new InvalidScheduleCityError("Unsupported city");
}

function datePartsInWarsaw(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
}

function addIsoDays(value: string, days: number) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function isRealIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.toISOString().slice(0, 10) === value;
}

export function parseRequestedDates(rawDates: string | null | undefined) {
  const today = datePartsInWarsaw().date;
  const dates = [...new Set((rawDates || today).split(",").map((date) => date.trim()).filter(Boolean))];

  if (dates.length === 0 || dates.length > 2) {
    throw new InvalidScheduleDateError("Оберіть одну дату або два дні вихідних.");
  }

  const maxDate = addIsoDays(today, 14);
  if (dates.some((date) => !isRealIsoDate(date) || date < today || date > maxDate)) {
    throw new InvalidScheduleDateError("Розклад доступний від сьогодні й на 14 днів наперед.");
  }

  return dates.sort();
}

async function fetchJson<T>(url: string, init?: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) throw new Error(`Upstream request failed with ${response.status}`);
    return await response.json() as T;
  } finally {
    clearTimeout(timeout);
  }
}

async function settleJobs<T>(jobs: Array<() => Promise<T>>) {
  const results: Array<PromiseSettledResult<T>> = new Array(jobs.length);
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

  await Promise.all(
    Array.from({ length: Math.min(UPSTREAM_CONCURRENCY, jobs.length) }, () => worker()),
  );
  return results;
}

function languageCodes(language: AudienceLanguage) {
  return language === "uk" ? ["uk", "ua", "ukr"] : ["en", "eng"];
}

function hasLanguageCode(values: string[] | undefined, language: AudienceLanguage) {
  const codes = languageCodes(language);
  return values?.some((value) => codes.includes(value.toLowerCase())) ?? false;
}

function hasAttributeLanguage(attributes: string[], prefix: string, language: AudienceLanguage) {
  const codes = languageCodes(language).join("|");
  return attributes.some((value) => new RegExp(`${prefix}-lang-(${codes})$`).test(value));
}

export function classifyCinemaCityLanguage(
  event: CinemaCityEvent,
  audienceLanguage: AudienceLanguage = "uk",
): LanguageType | null {
  const attributes = (event.attributeIds ?? []).map((attribute) => attribute.toLowerCase());
  const languages = event.languages ?? {};

  if (
    hasLanguageCode(languages.dubbed, audienceLanguage) ||
    hasLanguageCode(languages.voiceover, audienceLanguage) ||
    hasAttributeLanguage(attributes, "dubbed", audienceLanguage) ||
    hasAttributeLanguage(attributes, "voiceover", audienceLanguage)
  ) {
    return "dubbed";
  }
  if (
    hasLanguageCode(languages.subtitles, audienceLanguage) ||
    hasAttributeLanguage(attributes, "subbed", audienceLanguage)
  ) {
    return "subtitles";
  }

  const hasAlternateAudio = Boolean(
    languages.dubbed?.length || languages.voiceover?.length ||
    attributes.some((value) => /^(?:dubbed|voiceover)-lang-/.test(value)),
  );
  if (
    !hasAlternateAudio &&
    (hasLanguageCode(languages.original, audienceLanguage) ||
      hasAttributeLanguage(attributes, "original", audienceLanguage))
  ) {
    return "original";
  }
  return null;
}

export function classifyMultikinoLanguage(
  attributes: MultikinoAttribute[] | undefined,
  audienceLanguage: AudienceLanguage = "uk",
): LanguageType | null {
  const languageAttributes = (attributes ?? []).filter(
    (attribute) => attribute.attributeType?.toLowerCase() === "language",
  );

  const combinedText = languageAttributes
    .flatMap((attribute) => [attribute.name, attribute.shortName, attribute.value, attribute.description])
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (audienceLanguage === "en") {
    if (/\b(?:ua|ukraiński|ukrainian|україн)/i.test(combinedText)) return null;
    if (/(?:napisy[- ]?(?:en|eng)|english subtitles|angielskie napisy)/i.test(combinedText)) return "subtitles";
    if (/\b(?:en|eng|english|angielski)\b/i.test(combinedText)) return "dubbed";
    if (languageAttributes.some((attribute) => attribute.value?.toUpperCase() === "NAPISY")) return "original";
    return null;
  }

  for (const attribute of languageAttributes) {
    const text = [attribute.name, attribute.shortName, attribute.value].filter(Boolean).join(" ").toLowerCase();
    if (text.includes("napisy-ua") || text.includes("napisy ua") || (text.includes("ukrai") && text.includes("napis"))) {
      return "subtitles";
    }
  }

  for (const attribute of languageAttributes) {
    const name = attribute.name?.toLowerCase();
    const value = attribute.value?.toLowerCase();
    const text = [attribute.name, attribute.shortName, attribute.value].filter(Boolean).join(" ").toLowerCase();
    if (name === "ua" || value === "ua" || text.includes("ukraiński") || text.includes("україн")) {
      return "dubbed";
    }
  }

  return null;
}

function isUpcoming(startsAt: string) {
  const warsawNow = datePartsInWarsaw();
  const date = startsAt.slice(0, 10);
  const time = startsAt.slice(11, 16);
  return date > warsawNow.date || (date === warsawNow.date && time > warsawNow.time);
}

function safeCinemaCityBookingUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value, CINEMA_CITY_ORIGIN);
    if (url.protocol !== "https:") return null;
    if (
      url.hostname === "tickets.cinema-city.pl" &&
      /^\/api\/order\/\d+$/.test(url.pathname)
    ) {
      url.searchParams.set("lang", "pl");
      return url.toString();
    }
    if (
      url.hostname === "www.cinema-city.pl" &&
      /^\/pl\/booking-router\/launch\/\d+$/.test(url.pathname)
    ) return url.toString();
  } catch {
    return null;
  }
  return null;
}

function safeMultikinoBookingUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value, MULTIKINO_ORIGIN);
    if (
      url.protocol === "https:" &&
      url.hostname === "www.multikino.pl" &&
      /^\/rezerwacja-biletow\/podsumowanie\/[^/]+\/[^/]+\/[^/]+$/.test(url.pathname)
    ) return url.toString();
  } catch {
    return null;
  }
  return null;
}

function safePosterUrl(value: string | null | undefined, allowedHostname: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === allowedHostname ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function normalizeSourceTitle(value: string) {
  return value
    .replace(
      /\s+(?:ukrainian dubbing|ukrainian dubbed|ukraiński dubbing|z ukraińskim dubbingiem|napisy ukraińskie)$/i,
      "",
    )
    .trim();
}

function normalizedTitleKey(value: string) {
  return normalizeSourceTitle(value).toLocaleLowerCase("en").replace(/\s+/g, " ");
}

function containsUkrainianLetters(value: string) {
  return /[А-ЩЬЮЯЄІЇҐа-щьюяєіїґ]/u.test(value);
}

function looksLikeFilmDescription(value: string | undefined) {
  return /(?:фільм|film|movie|animated)/i.test(value ?? "");
}

async function resolveDisplayTitle(row: RawShowing, audienceLanguage: AudienceLanguage) {
  const cleanTitle = normalizeSourceTitle(row.title);
  if (audienceLanguage === "uk" && containsUkrainianLetters(cleanTitle)) return cleanTitle;
  if (audienceLanguage === "en" && row.provider === "Cinema City") return cleanTitle;

  const overrides = audienceLanguage === "uk" ? UKRAINIAN_TITLE_OVERRIDES : ENGLISH_TITLE_OVERRIDES;
  const override = overrides[normalizedTitleKey(cleanTitle)];
  if (override) return override;

  const cacheKey = `${audienceLanguage}:${normalizedTitleKey(cleanTitle)}:${row.releaseYear ?? ""}`;
  const cached = titleCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  let value: string | null = null;
  try {
    const query = new URLSearchParams({
      action: "wbsearchentities",
      format: "json",
      language: audienceLanguage,
      uselang: audienceLanguage,
      type: "item",
      limit: "10",
      search: cleanTitle,
    });
    const data = await fetchJson<WikidataResponse>(`${WIKIDATA_API}?${query}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Kinoden/0.1 Ukrainian cinema schedule",
      },
    });
    const candidates = (data.search ?? []).filter((candidate) =>
      candidate.label &&
      (audienceLanguage === "en" || containsUkrainianLetters(candidate.label)) &&
      looksLikeFilmDescription(candidate.description),
    );
    const yearMatch = row.releaseYear
      ? candidates.find((candidate) => candidate.description?.includes(String(row.releaseYear)))
      : undefined;
    value = yearMatch?.label ?? candidates[0]?.label ?? null;
  } catch {
    value = null;
  }

  titleCache.set(cacheKey, { value, expiresAt: Date.now() + TITLE_CACHE_TTL_MS });
  return value;
}

async function localizeRows(rows: RawShowing[], audienceLanguage: AudienceLanguage) {
  const uniqueFilms = new Map<string, RawShowing>();
  for (const row of rows) uniqueFilms.set(`${row.provider}:${row.filmId}`, row);

  const titles = new Map<string, string | null>();
  await Promise.all([...uniqueFilms.entries()].map(async ([key, row]) => {
    titles.set(key, await resolveDisplayTitle(row, audienceLanguage));
  }));

  return rows.flatMap((row): RawShowing[] => {
    const title = titles.get(`${row.provider}:${row.filmId}`);
    return title ? [{ ...row, title }] : [];
  });
}

function cinemaCityGenre(attributes: string[] | undefined, audienceLanguage: AudienceLanguage) {
  const genres = (attributes ?? [])
    .map((attribute) => GENRES[attribute.toLowerCase()]?.[audienceLanguage])
    .filter((genre): genre is string => Boolean(genre));
  return [...new Set(genres)].slice(0, 2).join(", ") || (audienceLanguage === "uk" ? "Фільм" : "Film");
}

function multikinoGenre(genres: unknown[] | undefined, audienceLanguage: AudienceLanguage) {
  if (!genres?.length) return audienceLanguage === "uk" ? "Фільм" : "Film";
  const labels = genres.flatMap((genre) => {
    if (typeof genre === "string") return [genre];
    if (genre && typeof genre === "object") {
      const record = genre as Record<string, unknown>;
      for (const key of ["name", "displayName", "value"]) {
        if (typeof record[key] === "string") return [record[key] as string];
      }
    }
    return [];
  });
  return labels.slice(0, 2).join(", ") || (audienceLanguage === "uk" ? "Фільм" : "Film");
}

function providerStatus(name: ProviderStatus["name"], fulfilled: number, total: number): ProviderStatus {
  return {
    name,
    status: fulfilled === 0 ? "error" : fulfilled === total ? "ok" : "partial",
  };
}

async function fetchCinemaCity(
  dates: string[],
  audienceLanguage: AudienceLanguage,
  city: CityId,
): Promise<ProviderBatch> {
  const jobs = dates.flatMap((date) => CINEMA_CITY_CINEMAS[city].map((cinema) => async () => {
    const url = `${CINEMA_CITY_API}/film-events/in-cinema/${cinema.id}/at-date/${date}?lang=en_GB`;
    const data = await fetchJson<CinemaCityResponse>(url, {
      headers: { Accept: "application/json;charset=utf-8" },
    });
    const films = new Map((data.body?.films ?? []).map((film) => [film.id, film]));

    return (data.body?.events ?? []).flatMap((event): RawShowing[] => {
      const languageType = classifyCinemaCityLanguage(event, audienceLanguage);
      const bookingUrl = safeCinemaCityBookingUrl(event.bookingLink)
        ?? safeCinemaCityBookingUrl(event.bookingRouterLaunchLink);
      const film = films.get(event.filmId);
      if (
        !languageType || !bookingUrl || !film || !isUpcoming(event.eventDateTime) ||
        event.soldOut || event.compositeBookingLink?.blockOnlineSales
      ) return [];

      return [{
        provider: "Cinema City",
        filmId: film.id,
        title: normalizeSourceTitle(film.name),
        posterUrl: safePosterUrl(film.posterLink, "www.cinema-city.pl"),
        genre: cinemaCityGenre(film.attributeIds, audienceLanguage),
        releaseYear: film.releaseYear,
        runtimeMinutes: film.length,
        cinema,
        languageType,
        showtime: {
          time: event.eventDateTime.slice(11, 16),
          date: event.eventDateTime.slice(0, 10),
          startsAt: event.eventDateTime,
          bookingUrl,
          sessionId: event.id,
        },
      }];
    });
  }));

  const settled = await settleJobs(jobs);
  const fulfilled = settled.filter((result) => result.status === "fulfilled");
  return {
    rows: await localizeRows(fulfilled.flatMap((result) => result.value), audienceLanguage),
    status: providerStatus("Cinema City", fulfilled.length, jobs.length),
  };
}

function cookiesFrom(response: Response) {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  const values = typeof headers.getSetCookie === "function"
    ? headers.getSetCookie()
    : (headers.get("set-cookie") ?? "").split(/,(?=\s*[\w-]+=)/);

  return values
    .map((value) => value.split(";", 1)[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

async function createAnonymousMultikinoSession() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch(`${MULTIKINO_API}/auth/token`, {
      method: "POST",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Multikino auth failed with ${response.status}`);
    const cookie = cookiesFrom(response);
    if (!cookie.includes("microservicesToken=")) throw new Error("Multikino did not create an anonymous session");
    return cookie;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchMultikino(
  dates: string[],
  audienceLanguage: AudienceLanguage,
  city: CityId,
): Promise<ProviderBatch> {
  let cookie: string;
  try {
    cookie = await createAnonymousMultikinoSession();
  } catch {
    return { rows: [], status: { name: "Multikino", status: "error" } };
  }

  const jobs = dates.flatMap((date) => MULTIKINO_CINEMAS[city].map((cinema) => async () => {
    const query = new URLSearchParams({
      showingDate: date,
      minEmbargoLevel: "2",
      includesSession: "true",
      includeSessionAttributes: "true",
    });
    const url = `${MULTIKINO_API}/showings/cinemas/${cinema.id}/films?${query}`;
    const data = await fetchJson<MultikinoResponse>(url, {
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Cookie: cookie,
      },
    });

    return (data.result ?? []).flatMap((film): RawShowing[] =>
      (film.showingGroups ?? []).flatMap((group) =>
        (group.sessions ?? []).flatMap((session): RawShowing[] => {
          const languageType = classifyMultikinoLanguage(session.attributes, audienceLanguage);
          const bookingUrl = safeMultikinoBookingUrl(session.bookingUrl);
          if (
            !languageType || !bookingUrl || !isUpcoming(session.startTime) ||
            (audienceLanguage === "en" && languageType === "original" && MULTIKINO_NON_ENGLISH_ORIGINAL_IDS.has(film.filmId)) ||
            session.isSoldOut || session.isBookingAvailable === false
          ) return [];

          return [{
            provider: "Multikino",
            filmId: film.filmId,
            title: film.filmTitle.trim(),
            posterUrl: safePosterUrl(film.posterImageSrc, "www.multikino.pl"),
            genre: multikinoGenre(film.genres, audienceLanguage),
            releaseYear: film.releaseYear ?? (film.releaseDate ? Number(film.releaseDate.slice(0, 4)) : undefined),
            runtimeMinutes: film.runningTime,
            cinema,
            languageType,
            showtime: {
              time: session.startTime.slice(11, 16),
              date: session.startTime.slice(0, 10),
              startsAt: session.showTimeWithTimeZone ?? session.startTime,
              bookingUrl,
              sessionId: session.sessionId,
            },
          }];
        }),
      ),
    );
  }));

  const settled = await settleJobs(jobs);
  const fulfilled = settled.filter((result) => result.status === "fulfilled");
  return {
    rows: await localizeRows(fulfilled.flatMap((result) => result.value), audienceLanguage),
    status: providerStatus("Multikino", fulfilled.length, jobs.length),
  };
}

function runtimeLabel(minutes: number | null | undefined, audienceLanguage: AudienceLanguage) {
  if (!minutes || minutes < 1) return audienceLanguage === "uk" ? "Тривалість не вказана" : "Runtime unavailable";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (audienceLanguage === "en") {
    if (hours === 0) return `${rest} min`;
    if (rest === 0) return `${hours} hr`;
    return `${hours} hr ${rest} min`;
  }
  if (hours === 0) return `${rest} хв`;
  if (rest === 0) return `${hours} год`;
  return `${hours} год ${rest} хв`;
}

function posterTone(value: string): Movie["posterTone"] {
  const tones: Movie["posterTone"][] = ["minecraft", "dragon", "mavka", "stitch"];
  const hash = [...value].reduce((total, character) => total + character.charCodeAt(0), 0);
  return tones[hash % tones.length];
}

function canonicalMovieKey(title: string) {
  return title
    .normalize("NFKC")
    .toLocaleLowerCase("uk-UA")
    .replace(/[’'`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function movieId(title: string) {
  let hash = 2_166_136_261;
  for (const character of canonicalMovieKey(title)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16_777_619);
  }
  return `movie-${(hash >>> 0).toString(36)}`;
}

function buildMovies(rows: RawShowing[], audienceLanguage: AudienceLanguage) {
  const movies = new Map<string, Movie>();
  const screeningMaps = new Map<string, Map<string, CinemaScreening>>();

  for (const row of rows) {
    const id = movieId(row.title);
    let movie = movies.get(id);
    if (!movie) {
      movie = {
        id,
        title: row.title,
        posterEyebrow: row.provider,
        posterTitle: row.title,
        posterTone: posterTone(id),
        posterUrl: row.posterUrl,
        genre: row.genre,
        runtime: runtimeLabel(row.runtimeMinutes, audienceLanguage),
        screenings: [],
      };
      movies.set(id, movie);
      screeningMaps.set(id, new Map());
    } else if (row.provider === "Multikino" && row.posterUrl) {
      movie.posterUrl = row.posterUrl;
    }

    const screeningKey = `${row.provider}:${row.cinema.id}:${row.languageType}`;
    const movieScreenings = screeningMaps.get(id)!;
    let screening = movieScreenings.get(screeningKey);
    if (!screening) {
      screening = {
        cinema: row.cinema.name,
        shortName: row.cinema.shortName,
        address: row.cinema.address,
        languageType: row.languageType,
        showtimes: [],
      };
      movieScreenings.set(screeningKey, screening);
      movie.screenings.push(screening);
    }

    if (!screening.showtimes.some((showtime) => showtime.sessionId === row.showtime.sessionId)) {
      screening.showtimes.push(row.showtime);
    }
  }

  for (const movie of movies.values()) {
    for (const screening of movie.screenings) {
      screening.showtimes.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    }
    movie.screenings.sort((a, b) => {
      const firstA = a.showtimes[0]?.startsAt ?? "";
      const firstB = b.showtimes[0]?.startsAt ?? "";
      return firstA.localeCompare(firstB) || a.cinema.localeCompare(b.cinema, audienceLanguage);
    });
  }

  return [...movies.values()].sort((a, b) => {
    const firstA = a.screenings[0]?.showtimes[0]?.startsAt ?? "";
    const firstB = b.screenings[0]?.showtimes[0]?.startsAt ?? "";
    return firstA.localeCompare(firstB) || a.title.localeCompare(b.title, audienceLanguage);
  });
}

export async function getSchedule(
  dates: string[],
  audienceLanguage: AudienceLanguage = "uk",
  city: CityId = "warsaw",
): Promise<ScheduleResponse> {
  const key = `${city}:${audienceLanguage}:${dates.join(",")}`;
  const cached = scheduleCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const [cinemaCity, multikino] = await Promise.all([
    fetchCinemaCity(dates, audienceLanguage, city),
    city === "warsaw" ? fetchMultikino(dates, audienceLanguage, city) : Promise.resolve(null),
  ]);
  const batches = multikino ? [cinemaCity, multikino] : [cinemaCity];

  if (batches.every((batch) => batch.status.status === "error")) {
    throw new Error("Live cinema schedules are temporarily unavailable");
  }

  const value: ScheduleResponse = {
    audienceLanguage,
    city,
    dates,
    movies: buildMovies(batches.flatMap((batch) => batch.rows), audienceLanguage),
    updatedAt: new Date().toISOString(),
    providers: batches.map((batch) => batch.status),
    live: true,
  };
  scheduleCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

export function repertoireDates() {
  const today = datePartsInWarsaw().date;
  return Array.from({ length: REPERTOIRE_DAYS_AHEAD + 1 }, (_, index) => addIsoDays(today, index));
}

export function getRepertoire(audienceLanguage: AudienceLanguage = "uk", city: CityId = "warsaw") {
  return getSchedule(repertoireDates(), audienceLanguage, city);
}
