"use client";

import Skeleton from "react-loading-skeleton";
import { useEffect, useMemo, useState } from "react";
import { AdminPage } from "./AdminPage";
import type { AudienceLanguage, CityId, LanguageType, Movie, ScheduleResponse } from "./schedule-types";
import { useAnalytics } from "./useAnalytics";
import { SponsorBanner } from "./SponsorBanner";
import { ShareFilm } from "./ShareFilm";
import { moviePath, parseFilmPath } from "./movie-route";
import { movieDescription, movieMetadata } from "./movie-metadata";

type Selection = "today" | "tomorrow" | "weekend" | "custom";
type DatePreference = { selection: Selection; customDate: string };
type ActivePage = "schedule" | "repertoire";
type ShowtimeDateMode = "none" | "weekday" | "date";
type ThemePreference = "system" | "light" | "dark";

const DAY_MS = 86_400_000;
const STORAGE_KEY = "kinoden:selected-date:v1";
const LANGUAGE_STORAGE_KEY = "kinoden:language:v1";
const CITY_STORAGE_KEY = "kinoden:city:v1";
const THEME_STORAGE_KEY = "kinoden:theme:v1";

function readThemePreference(): ThemePreference {
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  return saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
}

function text(language: AudienceLanguage, ukrainian: string, english: string) {
  return language === "uk" ? ukrainian : english;
}

function locale(language: AudienceLanguage) {
  return language === "uk" ? "uk-UA" : "en-GB";
}

function cityName(city: CityId, language: AudienceLanguage) {
  if (city === "krakow") return language === "uk" ? "Краків" : "Kraków";
  return language === "uk" ? "Варшава" : "Warsaw";
}

function cityLocative(city: CityId, language: AudienceLanguage) {
  if (language === "en") return cityName(city, language);
  return city === "krakow" ? "Кракові" : "Варшаві";
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function toLocalIso(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function fromLocalIso(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function sentenceCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function longDate(date: Date, language: AudienceLanguage) {
  return sentenceCase(
    new Intl.DateTimeFormat(locale(language), {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(date),
  );
}

function shortDate(date: Date, language: AudienceLanguage) {
  return new Intl.DateTimeFormat(locale(language), {
    day: "numeric",
    month: "short",
  })
    .format(date)
    .replace(".", "");
}

function shortWeekday(value: string, language: AudienceLanguage) {
  return sentenceCase(
    new Intl.DateTimeFormat(locale(language), { weekday: "short" })
      .format(fromLocalIso(value))
      .replace(".", ""),
  );
}

function updatedTime(value: string, language: AudienceLanguage) {
  return new Intl.DateTimeFormat(locale(language), {
    timeZone: "Europe/Warsaw",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function priceFromLabel(value: number, language: AudienceLanguage) {
  const price = new Intl.NumberFormat("pl-PL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return text(language, `від ${price} zł`, `from ${price} zł`);
}

function PricingNote({ language }: { language: AudienceLanguage }) {
  return (
    <aside className="pricing-note">
      <span aria-hidden="true">i</span>
      <p>
        {text(
          language,
          "Ціни «від» розраховані за відкритими тарифами кінотеатрів, перевіреними 20.08.2026. Остаточна сума залежить від місця, формату, доплат і акцій та відображається під час бронювання.",
          "Prices “from” are based on the cinemas’ published tariffs, checked on 20 Aug 2026. The final total depends on the seat, format, surcharges and promotions, and is shown during booking.",
        )}
      </p>
    </aside>
  );
}

function setMetaContent(attribute: "name" | "property", key: string, content?: string) {
  const selector = `meta[${attribute}="${key}"]`;
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!content) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = content;
}

function setCanonicalLink(href: string) {
  let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!element) {
    element = document.createElement("link");
    element.rel = "canonical";
    document.head.appendChild(element);
  }
  element.href = href;
}

function MovieArtwork({ movie, language, className = "" }: { movie: Movie; language: AudienceLanguage; className?: string }) {
  const [posterFailed, setPosterFailed] = useState(false);
  const hasPoster = Boolean(movie.posterUrl && !posterFailed);

  return (
    <div
      className={`poster poster-${movie.posterTone} ${hasPoster ? "poster-has-image" : ""} ${className}`.trim()}
      {...(!hasPoster ? { role: "img", "aria-label": text(language, `Постер фільму «${movie.title}»`, `Poster for “${movie.title}”`) } : {})}
    >
      {hasPoster ? (
        <>
          <img className="poster-backdrop" src={movie.posterUrl} alt="" aria-hidden="true" />
          <img
            className="poster-image"
            src={movie.posterUrl}
            alt={text(language, `Обкладинка фільму «${movie.title}»`, `Cover for “${movie.title}”`)}
            loading="lazy"
            decoding="async"
            onError={() => setPosterFailed(true)}
          />
        </>
      ) : (
        <>
          <span className="poster-overline">{movie.posterEyebrow}</span>
          <strong>{movie.posterTitle}</strong>
        </>
      )}
    </div>
  );
}

function movieWord(count: number, language: AudienceLanguage) {
  if (language === "en") return count === 1 ? "film" : "films";
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return "фільмів";
  if (last === 1) return "фільм";
  if (last >= 2 && last <= 4) return "фільми";
  return "фільмів";
}

function sessionWord(count: number, language: AudienceLanguage) {
  if (language === "en") return count === 1 ? "showtime" : "showtimes";
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return "сеансів";
  if (last === 1) return "сеанс";
  if (last >= 2 && last <= 4) return "сеанси";
  return "сеансів";
}

function cinemaWord(count: number, language: AudienceLanguage) {
  if (language === "en") return count === 1 ? "cinema" : "cinemas";
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return "кінотеатрів";
  if (last === 1) return "кінотеатр";
  if (last >= 2 && last <= 4) return "кінотеатри";
  return "кінотеатрів";
}

function languageLabel(type: LanguageType, language: AudienceLanguage) {
  if (language === "en") {
    if (type === "dubbed") return "English dub";
    if (type === "subtitles") return "English subtitles";
    return "English audio";
  }
  if (type === "dubbed") return "UA дубляж";
  if (type === "subtitles") return "UA субтитри";
  return "UA оригінал";
}

function readLanguage(): AudienceLanguage {
  const routeLanguage = parseFilmPath(window.location.pathname)?.language;
  if (routeLanguage) return routeLanguage;
  return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) === "en" ? "en" : "uk";
}

function readCity(): CityId {
  const routeCity = parseFilmPath(window.location.pathname)?.city;
  if (routeCity) return routeCity;
  return window.localStorage.getItem(CITY_STORAGE_KEY) === "krakow" ? "krakow" : "warsaw";
}

function upcomingWeekend(today: Date) {
  const weekday = today.getDay();
  const daysUntilSaturday = weekday === 6 ? 0 : weekday === 0 ? 6 : 6 - weekday;
  const saturday = addDays(today, daysUntilSaturday);
  return { saturday, sunday: addDays(saturday, 1) };
}

function readDatePreference(minDate: string, maxDate: string): DatePreference {
  const fallback: DatePreference = { selection: "today", customDate: minDate };

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return fallback;

    const parsed = JSON.parse(saved) as Partial<DatePreference>;
    const selection = parsed.selection && ["today", "tomorrow", "weekend", "custom"].includes(parsed.selection)
      ? parsed.selection
      : fallback.selection;
    const customDate = parsed.customDate && parsed.customDate >= minDate && parsed.customDate <= maxDate
      ? parsed.customDate
      : fallback.customDate;

    return { selection, customDate };
  } catch {
    return fallback;
  }
}

function SiteHeader({
  activePage,
  language,
  city,
  themePreference,
  onLanguageChange,
  onCityChange,
  onThemePreferenceChange,
}: {
  activePage: ActivePage;
  language: AudienceLanguage;
  city: CityId;
  themePreference: ThemePreference;
  onLanguageChange: (language: AudienceLanguage) => void;
  onCityChange: (city: CityId) => void;
  onThemePreferenceChange: (theme: ThemePreference) => void;
}) {
  const themeOptions = [
    { value: "system", icon: "◐", uk: "Автоматична тема", en: "Automatic theme" },
    { value: "light", icon: "☀", uk: "Світла тема", en: "Light theme" },
    { value: "dark", icon: "☾", uk: "Темна тема", en: "Dark theme" },
  ] as const;
  const activeTheme = themeOptions.find((option) => option.value === themePreference) ?? themeOptions[0];
  const nextTheme = themePreference === "system" ? "light" : themePreference === "light" ? "dark" : "system";
  const nextThemeLabel = themeOptions.find((option) => option.value === nextTheme) ?? themeOptions[0];

  return (
    <header className="topbar">
      <a className="brand" href="/" aria-label={text(language, "Кінодень — на головну", "CineDay — home")}>
        <span>{language === "uk" ? "Кінодень" : "CineDay"}</span>
      </a>
      <div className="header-controls">
        <label className="location-chip">
          <span className="location-dot" aria-hidden="true" />
          <span className="sr-only">{text(language, "Місто", "City")}</span>
          <select
            value={city}
            onChange={(event) => onCityChange(event.target.value as CityId)}
            aria-label={`${text(language, "Місто", "City")}: ${cityName(city, language)}`}
          >
            <option value="warsaw">{cityName("warsaw", language)}</option>
            <option value="krakow">{cityName("krakow", language)}</option>
          </select>
          <svg className="location-chevron" aria-hidden="true" viewBox="0 0 12 12">
            <path d="m2.5 4.5 3.5 3 3.5-3" />
          </svg>
        </label>
        <div className="language-switcher" role="group" aria-label={text(language, "Мова сайту й сеансів", "Site and showtime language")}>
          {(["uk", "en"] as const).map((value) => (
            <button
              className={language === value ? "active" : ""}
              type="button"
              aria-pressed={language === value}
              onClick={() => onLanguageChange(value)}
              key={value}
            >
              {value === "uk" ? "UA" : "EN"}
            </button>
          ))}
        </div>
        <div className="theme-switcher">
          <button
            className="active"
            type="button"
            aria-label={text(
              language,
              `${activeTheme.uk}. Перемкнути на: ${nextThemeLabel.uk.toLocaleLowerCase("uk-UA")}`,
              `${activeTheme.en}. Switch to: ${nextThemeLabel.en.toLocaleLowerCase("en-GB")}`,
            )}
            title={language === "uk" ? activeTheme.uk : activeTheme.en}
            onClick={() => onThemePreferenceChange(nextTheme)}
          >
            <span aria-hidden="true">{activeTheme.icon}</span>
          </button>
        </div>
      </div>
      <nav className="header-nav" aria-label={text(language, "Основна навігація", "Main navigation")}>
        <a className={activePage === "schedule" ? "active" : ""} href="/" aria-current={activePage === "schedule" ? "page" : undefined}>
          {text(language, "Сеанси", "Showtimes")}
        </a>
        <a className={activePage === "repertoire" ? "active" : ""} href="/repertuar" aria-current={activePage === "repertoire" ? "page" : undefined}>
          {text(language, "Репертуар", "Repertoire")}
        </a>
        <a
          href="https://t.me/kinoden_pl"
          target="_blank"
          rel="noopener noreferrer"
          aria-label={language === "uk" ? "КіноДень у Telegram" : "CineDay on Telegram (Ukrainian)"}
        >
          Telegram
        </a>
      </nav>
    </header>
  );
}

function LoadingCards({ language }: { language: AudienceLanguage }) {
  return (
    <div className="loading-grid" role="status" aria-live="polite">
      <span className="sr-only">{text(language, "Оновлюємо живий розклад…", "Updating the live schedule…")}</span>
      {[0, 1].map((item) => (
        <article className="movie-card loading-card" key={item}>
          <Skeleton height={250} borderRadius={0} baseColor="var(--panel-soft)" highlightColor="var(--panel-raised)" />
          <div className="movie-content">
            <Skeleton width="66%" height={25} baseColor="var(--panel-soft)" highlightColor="var(--panel-raised)" />
            <Skeleton width="42%" height={12} baseColor="var(--panel-soft)" highlightColor="var(--panel-raised)" />
            <div className="loading-cinema">
              <Skeleton width="48%" height={14} baseColor="var(--panel-soft)" highlightColor="var(--panel-raised)" />
              <Skeleton width="82%" height={42} borderRadius={11} baseColor="var(--panel-soft)" highlightColor="var(--panel-raised)" />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function MovieCard({
  movie,
  dateMode,
  collapsible = false,
  language,
  city,
}: {
  movie: Movie;
  dateMode: ShowtimeDateMode;
  collapsible?: boolean;
  language: AudienceLanguage;
  city: CityId;
}) {
  const [screeningsOpen, setScreeningsOpen] = useState(false);
  const showtimeCount = movie.screenings.reduce((total, screening) => total + screening.showtimes.length, 0);
  const cinemaCount = new Set(movie.screenings.map((screening) => screening.cinema)).size;
  const providers = [...new Set(movie.screenings.map((screening) => screening.provider))];
  const detailPath = moviePath(movie, language, city);
  const cinemaRows = (
    <div className="cinema-list">
      {movie.screenings.map((screening) => (
        <section className="cinema-row" key={`${movie.id}-${screening.cinema}-${screening.languageType}`}>
          <div className="cinema-line">
            <div className="cinema-name">
              <strong>{screening.cinema}</strong>
              <span>{screening.address}</span>
            </div>
            <span className="language-badge">{languageLabel(screening.languageType, language)}</span>
          </div>
          <div className="showtimes" aria-label={`${text(language, "Сеанси", "Showtimes at")} ${screening.cinema}`}>
            {screening.showtimes.map((showtime) => (
              <a
                href={showtime.bookingUrl}
                data-booking-link=""
                key={showtime.sessionId}
                target="_blank"
                rel="noreferrer"
                aria-label={`${movie.title}, ${screening.cinema}, ${dateMode === "weekday" ? `${shortWeekday(showtime.date, language)}, ` : dateMode === "date" ? `${shortDate(fromLocalIso(showtime.date), language)}, ` : ""}${showtime.time}${showtime.priceFrom !== undefined ? `, ${priceFromLabel(showtime.priceFrom, language)}` : ""}. ${text(language, "Відкрити бронювання цього сеансу", "Open booking for this showtime")}`}
              >
                <span className="showtime-main">
                  {dateMode !== "none" && (
                    <span className={`showtime-day ${dateMode === "date" ? "showtime-date" : ""}`}>
                      {dateMode === "weekday" ? shortWeekday(showtime.date, language) : shortDate(fromLocalIso(showtime.date), language)}
                    </span>
                  )}
                  <span>{showtime.time}</span>
                </span>
                {showtime.priceFrom !== undefined && (
                  <span className="showtime-price">{priceFromLabel(showtime.priceFrom, language)}</span>
                )}
              </a>
            ))}
          </div>
        </section>
      ))}
    </div>
  );

  return (
    <article className="movie-card" id={movie.id}>
      <a
        className="movie-poster-link"
        href={detailPath}
        aria-label={text(language, `Детальніше про фільм «${movie.title}»`, `More about “${movie.title}”`)}
      >
        <MovieArtwork movie={movie} language={language} />
      </a>

      <div className="movie-content">
        <div className="movie-title-row">
          <div>
            <h3><a href={detailPath}>{movie.title}</a></h3>
            <p>{movie.genre} · {movie.runtime}</p>
          </div>
          <div
            className="provider-badges"
            aria-label={text(language, "Мережі кінотеатрів", "Cinema chains")}
          >
            {providers.map((provider) => (
              <span className="provider-badge" data-provider={provider} key={provider}>
                {provider}
              </span>
            ))}
          </div>
        </div>

        <a className="movie-details-link" href={detailPath}>
          {text(language, "Про фільм і всі сеанси", "Film details and all showtimes")} <span aria-hidden="true">→</span>
        </a>

        {collapsible ? (
          <div className={`screenings-disclosure ${screeningsOpen ? "open" : ""}`}>
            <button
              className="screenings-summary"
              type="button"
              aria-expanded={screeningsOpen}
              aria-controls={`${movie.id}-screenings`}
              onClick={() => setScreeningsOpen((open) => !open)}
            >
              <span>{showtimeCount} {sessionWord(showtimeCount, language)} · {cinemaCount} {cinemaWord(cinemaCount, language)}</span>
              <span className="disclosure-chevron" aria-hidden="true" />
            </button>
            <div
              className="screenings-panel"
              id={`${movie.id}-screenings`}
              aria-hidden={!screeningsOpen}
              inert={!screeningsOpen}
            >
              {cinemaRows}
            </div>
          </div>
        ) : cinemaRows}
      </div>
    </article>
  );
}

function SchedulePage({
  language,
  city,
  themePreference,
  onLanguageChange,
  onCityChange,
  onThemePreferenceChange,
}: {
  language: AudienceLanguage;
  city: CityId;
  themePreference: ThemePreference;
  onLanguageChange: (language: AudienceLanguage) => void;
  onCityChange: (city: CityId) => void;
  onThemePreferenceChange: (theme: ThemePreference) => void;
}) {
  const today = useMemo(() => {
    const current = new Date();
    return new Date(current.getFullYear(), current.getMonth(), current.getDate());
  }, []);
  const tomorrow = useMemo(() => addDays(today, 1), [today]);
  const weekend = useMemo(() => upcomingWeekend(today), [today]);
  const minDate = toLocalIso(today);
  const maxDate = toLocalIso(new Date(today.getTime() + DAY_MS * 14));

  const [datePreference, setDatePreference] = useState<DatePreference>(() => readDatePreference(minDate, maxDate));
  const { selection, customDate } = datePreference;
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ selection, customDate }));
  }, [customDate, selection]);

  useEffect(() => {
    document.title = text(
      language,
      `Кінодень — кіно українською у ${cityLocative(city, language)}`,
      `CineDay — films in English in ${cityLocative(city, language)}`,
    );
  }, [city, language]);

  const requestedDates = useMemo(() => {
    if (selection === "today") return [toLocalIso(today)];
    if (selection === "tomorrow") return [toLocalIso(tomorrow)];
    if (selection === "weekend") return [toLocalIso(weekend.saturday), toLocalIso(weekend.sunday)];
    return [customDate];
  }, [customDate, selection, today, tomorrow, weekend]);
  const datesKey = requestedDates.join(",");
  const requestKey = `${city}:${language}:${datesKey}:${refreshKey}`;
  const [requestState, setRequestState] = useState<{
    key: string;
    schedule: ScheduleResponse | null;
    error: string | null;
  }>({ key: "", schedule: null, error: null });
  const loading = requestState.key !== requestKey;
  const schedule = loading ? null : requestState.schedule;
  const error = loading ? null : requestState.error;

  useEffect(() => {
    const controller = new AbortController();

    const query = new URLSearchParams({ dates: datesKey, language, city });
    fetch(`/api/schedule?${query}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json() as ScheduleResponse | { error?: string };
        if (!response.ok) {
          throw new Error(text(language, "Не вдалося оновити розклад.", "The schedule could not be updated."));
        }
        return body as ScheduleResponse;
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setRequestState({ key: requestKey, schedule: data, error: null });
        }
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setRequestState({
          key: requestKey,
          schedule: null,
          error: reason instanceof Error ? reason.message : text(language, "Не вдалося оновити розклад.", "The schedule could not be updated."),
        });
      });

    return () => controller.abort();
  }, [city, datesKey, language, requestKey]);

  function transitionTo(nextSelection: Selection, nextDate?: string) {
    setDatePreference((current) => ({
      selection: nextSelection,
      customDate: nextDate ?? current.customDate,
    }));
  }

  function stepToDate(nextDate: string) {
    if (nextDate === minDate) transitionTo("today");
    else if (nextDate === toLocalIso(tomorrow)) transitionTo("tomorrow");
    else transitionTo("custom", nextDate);
    setCalendarOpen(false);
  }

  const selectedDate = selection === "today"
    ? today
    : selection === "tomorrow"
      ? tomorrow
      : selection === "custom"
        ? fromLocalIso(customDate)
        : weekend.saturday;

  const previousDate = addDays(fromLocalIso(requestedDates[0]), -1);
  const nextDate = addDays(fromLocalIso(requestedDates[requestedDates.length - 1]), 1);
  const previousDateValue = toLocalIso(previousDate);
  const nextDateValue = toLocalIso(nextDate);
  const canGoPrevious = previousDateValue >= minDate;
  const canGoNext = nextDateValue <= maxDate;

  const visibleMovies = schedule?.movies ?? [];
  const nextScreening = visibleMovies
    .flatMap((movie) =>
      movie.screenings.flatMap((screening) =>
        screening.showtimes.map((showtime) => ({ movie, screening, showtime })),
      ),
    )
    .sort((a, b) => a.showtime.startsAt.localeCompare(b.showtime.startsAt))[0];

  const activeLabel = selection === "today"
    ? text(language, "Сьогодні", "Today")
    : selection === "tomorrow"
      ? text(language, "Завтра", "Tomorrow")
      : selection === "weekend"
        ? text(language, "Цими вихідними", "This weekend")
        : shortDate(selectedDate, language);

  const dateKicker = selection === "weekend"
    ? `${shortDate(weekend.saturday, language)} — ${shortDate(weekend.sunday, language)}`
    : longDate(selectedDate, language);

  const activeProviders = schedule?.providers.filter((provider) => provider.status !== "error") ?? [];
  const hasPartialData = schedule?.providers.some((provider) => provider.status !== "ok") ?? false;

  return (
    <main className="site-shell">
      <SiteHeader
        activePage="schedule"
        language={language}
        city={city}
        themePreference={themePreference}
        onLanguageChange={onLanguageChange}
        onCityChange={onCityChange}
        onThemePreferenceChange={onThemePreferenceChange}
      />

      <section className="intro" id="top">
        <p className="eyebrow">
          {text(
            language,
            `Кіно українською у ${cityLocative(city, language)}`,
            `Films in English in ${cityLocative(city, language)}`,
          )}
        </p>
        <h1>{text(language, "Що дивимось?", "What are we watching?")}</h1>
        <p className="intro-copy">
          {text(language, "Живі сеанси міста — від афіші одразу до квитка.", "Live city showtimes — straight from the programme to your ticket.")}
        </p>
      </section>

      <section className="date-control-area" aria-label={text(language, "Дата сеансів", "Showtime date")}>
        <div className="date-navigation">
          <button
            className="date-step-button previous"
            type="button"
            disabled={!canGoPrevious}
            aria-label={text(language, `Попередня дата — ${longDate(previousDate, language)}`, `Previous date — ${longDate(previousDate, language)}`)}
            onClick={() => stepToDate(previousDateValue)}
          >
            <span className="date-step-chevron" aria-hidden="true" />
          </button>

          <nav className="day-selector" aria-label={text(language, "Оберіть день", "Choose a day")}>
            {([
              ["today", text(language, "Сьогодні", "Today")],
              ["tomorrow", text(language, "Завтра", "Tomorrow")],
              ["weekend", text(language, "Вихідні", "Weekend")],
            ] as const).map(([value, label]) => (
              <button
                className={`day-button ${selection === value ? "active" : ""}`}
                type="button"
                onClick={() => transitionTo(value)}
                aria-pressed={selection === value}
                key={value}
              >
                {label}
              </button>
            ))}
            <button
              className={`calendar-button ${selection === "custom" ? "active" : ""}`}
              type="button"
              aria-label={selection === "custom"
                ? text(language, `Обрано ${longDate(selectedDate, language)}. Змінити дату`, `${longDate(selectedDate, language)} selected. Change date`)
                : text(language, "Обрати іншу дату", "Choose another date")}
              aria-expanded={calendarOpen}
              aria-controls="calendar-panel"
              onClick={() => setCalendarOpen((open) => !open)}
            >
              <span aria-hidden="true">＋</span>
              {selection === "custom" && <span>{shortDate(selectedDate, language)}</span>}
            </button>
          </nav>

          <button
            className="date-step-button next"
            type="button"
            disabled={!canGoNext}
            aria-label={text(language, `Наступна дата — ${longDate(nextDate, language)}`, `Next date — ${longDate(nextDate, language)}`)}
            onClick={() => stepToDate(nextDateValue)}
          >
            <span className="date-step-chevron" aria-hidden="true" />
          </button>
        </div>

        {calendarOpen && (
          <div className="calendar-panel" id="calendar-panel">
            <div>
              <strong>{text(language, "Обери дату", "Choose a date")}</strong>
              <span>{text(language, "Кінотеатри публікують розклад поступово, до 14 днів наперед", "Cinemas publish showtimes gradually, up to 14 days ahead")}</span>
            </div>
            <input
              type="date"
              min={minDate}
              max={maxDate}
              value={customDate}
              aria-label={text(language, "Дата сеансів", "Showtime date")}
              onChange={(event) => {
                if (!event.target.value) return;
                transitionTo("custom", event.target.value);
                setCalendarOpen(false);
              }}
            />
          </div>
        )}
      </section>

      {nextScreening && !loading && (
        <section className="next-screening" aria-labelledby="next-screening-title">
          <div className="next-icon" aria-hidden="true">▶</div>
          <div className="next-copy">
            <p className="section-kicker" id="next-screening-title">{text(language, "Найближчий сеанс", "Next showtime")}</p>
            <p className="next-title">{nextScreening.movie.title}</p>
            <p className="next-meta">
              {selection === "weekend" && `${shortWeekday(nextScreening.showtime.date, language)} · `}
              {nextScreening.screening.shortName} · {languageLabel(nextScreening.screening.languageType, language)}
            </p>
          </div>
          <a
            className="next-time"
            href={nextScreening.showtime.bookingUrl}
            data-booking-link=""
            target="_blank"
            rel="noreferrer"
            aria-label={`${nextScreening.movie.title}, ${nextScreening.showtime.time}${nextScreening.showtime.priceFrom !== undefined ? `, ${priceFromLabel(nextScreening.showtime.priceFrom, language)}` : ""}. ${text(language, "Відкрити бронювання цього сеансу", "Open booking for this showtime")}`}
          >
            <span className="next-time-main">{nextScreening.showtime.time} <span aria-hidden="true">↗</span></span>
            {nextScreening.showtime.priceFrom !== undefined && (
              <span className="next-time-price">{priceFromLabel(nextScreening.showtime.priceFrom, language)}</span>
            )}
          </a>
        </section>
      )}

      <SponsorBanner language={language} />
      <section className="movie-section" aria-labelledby="schedule-title" aria-busy={loading}>
        <div className="section-heading">
          <div>
            <p className="section-kicker">{dateKicker}</p>
            <h2 id="schedule-title">{text(language, `${activeLabel} в кіно`, `${activeLabel} at the cinema`)}</h2>
          </div>
          {!loading && visibleMovies.length > 0 && (
            <span className="movie-count">
              {visibleMovies.length} {movieWord(visibleMovies.length, language)}
            </span>
          )}
        </div>

        {loading ? (
          <LoadingCards language={language} />
        ) : error ? (
          <div className="empty-state error-state" role="alert">
            <span className="empty-mark" aria-hidden="true">↻</span>
            <h3>{text(language, "Розклад не оновився", "The schedule did not update")}</h3>
            <p>{error}</p>
            <button type="button" onClick={() => setRefreshKey((value) => value + 1)}>{text(language, "Спробувати ще раз", "Try again")}</button>
          </div>
        ) : visibleMovies.length > 0 ? (
          <div className="movie-grid">
            {visibleMovies.map((movie) => (
              <MovieCard
                movie={movie}
                dateMode={selection === "weekend" ? "weekday" : "none"}
                collapsible={language === "en"}
                language={language}
                city={city}
                key={movie.id}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state" role="status">
            <span className="empty-mark" aria-hidden="true">○</span>
            <h3>{text(language, "Українських сеансів на цю дату немає", "There are no English-language showtimes on this date")}</h3>
            <p>{text(language, "Перевірили актуальні розклади кінотеатрів. Спробуй інший день — нові сеанси з’являються поступово.", "We checked the current cinema schedules. Try another day — new showtimes are added gradually.")}</p>
            <button type="button" onClick={() => transitionTo("tomorrow")}>{text(language, "Показати завтра", "Show tomorrow")}</button>
          </div>
        )}
      </section>

      {!loading && !error && visibleMovies.length > 0 && <PricingNote language={language} />}

      <footer className="footer">
        <p>
          <span className={`status-dot ${hasPartialData || error ? "status-dot-warning" : ""}`} aria-hidden="true" />
          {loading
            ? text(language, "Оновлюємо живий розклад…", "Updating the live schedule…")
            : error
              ? text(language, "Живий розклад тимчасово недоступний", "The live schedule is temporarily unavailable")
              : `${text(language, "Живий розклад", "Live schedule")} · ${activeProviders.map((provider) => provider.name).join(" + ")}${hasPartialData ? text(language, " · часткові дані", " · partial data") : ""} · ${updatedTime(schedule!.updatedAt, language)}`}
        </p>
        <p>{text(language, "Кожна година відкриває офіційне бронювання саме обраного сеансу.", "Every time button opens the official booking page for that exact showtime.")}</p>
      </footer>
    </main>
  );
}

function RepertoirePage({
  language,
  city,
  themePreference,
  onLanguageChange,
  onCityChange,
  onThemePreferenceChange,
}: {
  language: AudienceLanguage;
  city: CityId;
  themePreference: ThemePreference;
  onLanguageChange: (language: AudienceLanguage) => void;
  onCityChange: (city: CityId) => void;
  onThemePreferenceChange: (theme: ThemePreference) => void;
}) {
  const [refreshKey, setRefreshKey] = useState(0);
  const requestKey = `${city}:${language}:${refreshKey}`;
  const [requestState, setRequestState] = useState<{
    key: string;
    schedule: ScheduleResponse | null;
    error: string | null;
  }>({ key: "", schedule: null, error: null });
  const loading = requestState.key !== requestKey;
  const schedule = loading ? null : requestState.schedule;
  const error = loading ? null : requestState.error;

  useEffect(() => {
    document.title = text(
      language,
      `Репертуар українською у ${cityLocative(city, language)} — Кінодень`,
      `English-language repertoire in ${cityLocative(city, language)} — CineDay`,
    );
    const controller = new AbortController();

    const query = new URLSearchParams({ language, city });
    fetch(`/api/repertoire?${query}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json() as ScheduleResponse | { error?: string };
        if (!response.ok) {
          throw new Error(text(language, "Не вдалося оновити весь репертуар.", "The full repertoire could not be updated."));
        }
        return body as ScheduleResponse;
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setRequestState({ key: requestKey, schedule: data, error: null });
        }
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setRequestState({
          key: requestKey,
          schedule: null,
          error: reason instanceof Error ? reason.message : text(language, "Не вдалося оновити весь репертуар.", "The full repertoire could not be updated."),
        });
      });

    return () => controller.abort();
  }, [city, language, requestKey]);

  const movies = schedule?.movies ?? [];
  const firstDate = schedule?.dates[0];
  const lastDate = schedule?.dates.at(-1);
  const periodLabel = firstDate && lastDate
    ? `${shortDate(fromLocalIso(firstDate), language)} — ${shortDate(fromLocalIso(lastDate), language)}`
    : text(language, "Найближчі 15 днів", "Next 15 days");
  const activeProviders = schedule?.providers.filter((provider) => provider.status !== "error") ?? [];
  const hasPartialData = schedule?.providers.some((provider) => provider.status !== "ok") ?? false;

  return (
    <main className="site-shell repertoire-page">
      <SiteHeader
        activePage="repertoire"
        language={language}
        city={city}
        themePreference={themePreference}
        onLanguageChange={onLanguageChange}
        onCityChange={onCityChange}
        onThemePreferenceChange={onThemePreferenceChange}
      />

      <section className="intro" id="top">
        <p className="eyebrow">{text(language, "Весь український репертуар", "All English-language films")}</p>
        <h1>{text(language, "Усе, що скоро в кіно", "Everything coming to cinemas")}</h1>
        <p className="intro-copy">
          {text(
            language,
            `Усі вже опубліковані фільми й сеанси українською у ${cityLocative(city, language)} — незалежно від дати та мережі кінотеатрів.`,
            `Every published English-language film and showtime in ${cityLocative(city, language)}, across dates and cinema chains.`,
          )}
        </p>
      </section>

      <SponsorBanner language={language} />
      <section className="movie-section" aria-labelledby="repertoire-title" aria-busy={loading}>
        <div className="section-heading repertoire-heading">
          <div>
            <p className="section-kicker">{periodLabel}</p>
            <h2 id="repertoire-title">{text(language, "Повний репертуар", "Full repertoire")}</h2>
          </div>
          {!loading && movies.length > 0 && (
            <span className="movie-count">{movies.length} {movieWord(movies.length, language)}</span>
          )}
        </div>

        {loading ? (
          <LoadingCards language={language} />
        ) : error ? (
          <div className="empty-state error-state" role="alert">
            <span className="empty-mark" aria-hidden="true">↻</span>
            <h3>{text(language, "Репертуар не оновився", "The repertoire did not update")}</h3>
            <p>{error}</p>
            <button type="button" onClick={() => setRefreshKey((value) => value + 1)}>{text(language, "Спробувати ще раз", "Try again")}</button>
          </div>
        ) : movies.length > 0 ? (
          <div className="movie-grid">
            {movies.map((movie) => <MovieCard movie={movie} dateMode="date" language={language} city={city} collapsible key={movie.id} />)}
          </div>
        ) : (
          <div className="empty-state" role="status">
            <span className="empty-mark" aria-hidden="true">○</span>
            <h3>{text(language, "Опублікованих українських сеансів поки немає", "No English-language showtimes have been published yet")}</h3>
            <p>{text(language, "Кінотеатри додають нові дати поступово. Спробуй оновити репертуар трохи пізніше.", "Cinemas add new dates gradually. Try refreshing the repertoire a little later.")}</p>
            <button type="button" onClick={() => setRefreshKey((value) => value + 1)}>{text(language, "Оновити", "Refresh")}</button>
          </div>
        )}
      </section>

      {!loading && !error && movies.length > 0 && <PricingNote language={language} />}

      <footer className="footer">
        <p>
          <span className={`status-dot ${hasPartialData || error ? "status-dot-warning" : ""}`} aria-hidden="true" />
          {loading
            ? text(language, "Збираємо весь живий репертуар…", "Collecting the full live repertoire…")
            : error
              ? text(language, "Живий репертуар тимчасово недоступний", "The live repertoire is temporarily unavailable")
              : `${text(language, "Живий репертуар", "Live repertoire")} · ${activeProviders.map((provider) => provider.name).join(" + ")}${hasPartialData ? text(language, " · часткові дані", " · partial data") : ""} · ${updatedTime(schedule!.updatedAt, language)}`}
        </p>
        <p>{text(language, "Показуємо опубліковані сеанси на 14 днів наперед.", "Showing published showtimes up to 14 days ahead.")}</p>
      </footer>
    </main>
  );
}

function FilmDetailPage({
  movieId,
  language,
  city,
  themePreference,
  onLanguageChange,
  onCityChange,
  onThemePreferenceChange,
}: {
  movieId: string;
  language: AudienceLanguage;
  city: CityId;
  themePreference: ThemePreference;
  onLanguageChange: (language: AudienceLanguage) => void;
  onCityChange: (city: CityId) => void;
  onThemePreferenceChange: (theme: ThemePreference) => void;
}) {
  const [refreshKey, setRefreshKey] = useState(0);
  const requestKey = `${city}:${language}:${movieId}:${refreshKey}`;
  const [requestState, setRequestState] = useState<{
    key: string;
    schedule: ScheduleResponse | null;
    error: string | null;
  }>({ key: "", schedule: null, error: null });
  const loading = requestState.key !== requestKey;
  const schedule = loading ? null : requestState.schedule;
  const error = loading ? null : requestState.error;
  const movie = schedule?.movies.find((item) => item.detailId === movieId) ?? null;
  const canonicalPath = movie ? moviePath(movie, language, city) : window.location.pathname;

  useAnalytics({
    path: canonicalPath,
    language,
    city,
    pageTitle: movie?.title,
    enabled: Boolean(movie),
  });

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ language, city });
    fetch(`/api/repertoire?${query}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json() as ScheduleResponse | { error?: string };
        if (!response.ok) {
          throw new Error(text(language, "Не вдалося завантажити інформацію про фільм.", "The film details could not be loaded."));
        }
        return body as ScheduleResponse;
      })
      .then((data) => {
        if (!controller.signal.aborted) setRequestState({ key: requestKey, schedule: data, error: null });
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setRequestState({
          key: requestKey,
          schedule: null,
          error: reason instanceof Error ? reason.message : text(language, "Не вдалося завантажити інформацію про фільм.", "The film details could not be loaded."),
        });
      });

    return () => controller.abort();
  }, [city, language, movieId, requestKey]);

  useEffect(() => {
    if (!movie) return;
    const metadata = movieMetadata(movie, language, city);
    const canonicalUrl = `${window.location.origin}${metadata.path}`;
    const { description, title } = metadata;
    document.title = title;
    setMetaContent("name", "description", description);
    setMetaContent("property", "og:type", "video.movie");
    setMetaContent("property", "og:title", title);
    setMetaContent("property", "og:description", description);
    setMetaContent("property", "og:image", movie.posterUrl);
    setMetaContent("property", "og:url", canonicalUrl);
    setMetaContent("name", "twitter:title", title);
    setMetaContent("name", "twitter:description", description);
    setMetaContent("name", "twitter:image", movie.posterUrl);
    setMetaContent("name", "twitter:card", movie.posterUrl ? "summary_large_image" : "summary");
    setCanonicalLink(canonicalUrl);
    if (window.location.pathname !== metadata.path) {
      window.history.replaceState(null, "", `${metadata.path}${window.location.search}${window.location.hash}`);
    }
  }, [city, language, movie]);

  const dateGroups = useMemo(() => {
    if (!movie) return [];
    const groups = new Map<string, Array<{
      screening: Movie["screenings"][number];
      showtimes: Movie["screenings"][number]["showtimes"];
    }>>();

    for (const screening of movie.screenings) {
      const byDate = new Map<string, Movie["screenings"][number]["showtimes"]>();
      for (const showtime of screening.showtimes) {
        const current = byDate.get(showtime.date) ?? [];
        current.push(showtime);
        byDate.set(showtime.date, current);
      }
      for (const [date, showtimes] of byDate) {
        const current = groups.get(date) ?? [];
        current.push({ screening, showtimes: showtimes.sort((a, b) => a.startsAt.localeCompare(b.startsAt)) });
        groups.set(date, current);
      }
    }

    return [...groups.entries()]
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .map(([date, screenings]) => ({ date, screenings }));
  }, [movie]);

  const shellHeader = (
    <SiteHeader
      activePage="repertoire"
      language={language}
      city={city}
      themePreference={themePreference}
      onLanguageChange={onLanguageChange}
      onCityChange={onCityChange}
      onThemePreferenceChange={onThemePreferenceChange}
    />
  );

  if (loading) {
    return (
      <main className="site-shell film-detail-page">
        {shellHeader}
        <div className="film-back-row"><a href="/repertuar">← {text(language, "До репертуару", "Back to repertoire")}</a></div>
        <section className="film-detail-loading" aria-live="polite">
          <Skeleton height={520} borderRadius={0} baseColor="#171714" highlightColor="#24241f" />
          <div>
            <Skeleton width="30%" height={13} baseColor="#1d1d19" highlightColor="#2a2a24" />
            <Skeleton width="86%" height={72} baseColor="#1d1d19" highlightColor="#2a2a24" />
            <Skeleton count={4} height={13} baseColor="#1d1d19" highlightColor="#2a2a24" />
          </div>
        </section>
      </main>
    );
  }

  if (error || !movie) {
    return (
      <main className="site-shell film-detail-page">
        {shellHeader}
        <div className="film-back-row"><a href="/repertuar">← {text(language, "До репертуару", "Back to repertoire")}</a></div>
        <div className="empty-state error-state" role="alert">
          <span className="empty-mark" aria-hidden="true">{error ? "↻" : "○"}</span>
          <h1>{error
            ? text(language, "Сторінка не завантажилась", "The page did not load")
            : text(language, "Цього фільму зараз немає в обраному репертуарі", "This film is not currently in the selected repertoire")}</h1>
          <p>{error ?? text(language, "Спробуй змінити місто чи мову або повернися до повного репертуару.", "Try another city or language, or return to the full repertoire.")}</p>
          {error
            ? <button type="button" onClick={() => setRefreshKey((value) => value + 1)}>{text(language, "Спробувати ще раз", "Try again")}</button>
            : <a className="empty-state-link" href="/repertuar">{text(language, "Відкрити репертуар", "Open repertoire")}</a>}
        </div>
      </main>
    );
  }

  const providers = [...new Set(movie.screenings.map((screening) => screening.provider))];
  const showtimeCount = movie.screenings.reduce((total, screening) => total + screening.showtimes.length, 0);
  const cinemaCount = new Set(movie.screenings.map((screening) => screening.cinema)).size;
  const prices = movie.screenings
    .flatMap((screening) => screening.showtimes)
    .flatMap((showtime) => showtime.priceFrom === undefined ? [] : [showtime.priceFrom]);
  const lowestPrice = prices.length > 0 ? Math.min(...prices) : undefined;
  const description = movieDescription(movie, language);

  return (
    <main className="site-shell film-detail-page">
      {shellHeader}
      <div className="film-back-row"><a href="/repertuar">← {text(language, "До репертуару", "Back to repertoire")}</a></div>

      <article className="film-hero">
        <MovieArtwork movie={movie} language={language} className="film-detail-artwork" />
        <div className="film-hero-copy">
          <div className="provider-badges" aria-label={text(language, "Мережі кінотеатрів", "Cinema chains")}>
            {providers.map((provider) => <span className="provider-badge" data-provider={provider} key={provider}>{provider}</span>)}
          </div>
          <p className="section-kicker">{text(language, `Кіно українською у ${cityLocative(city, language)}`, `Films in English in ${cityLocative(city, language)}`)}</p>
          <h1>{movie.title}</h1>
          <p className="film-meta">{movie.genre} <span>·</span> {movie.runtime}</p>
          <div className="film-description-block">
            <h2>{text(language, "Про фільм", "About the film")}</h2>
            <p>{description}</p>
          </div>
          <ShareFilm path={canonicalPath} language={language} title={movie.title} />
          <dl className="film-facts">
            <div><dt>{text(language, "Сеанси", "Showtimes")}</dt><dd>{showtimeCount}</dd></div>
            <div><dt>{text(language, "Кінотеатри", "Cinemas")}</dt><dd>{cinemaCount}</dd></div>
            <div><dt>{text(language, "Квитки", "Tickets")}</dt><dd>{lowestPrice === undefined ? "—" : priceFromLabel(lowestPrice, language)}</dd></div>
          </dl>
        </div>
      </article>

      <section className="film-showtimes-section" aria-labelledby="film-showtimes-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">{text(language, "Найближчі 15 днів", "Next 15 days")}</p>
            <h2 id="film-showtimes-title">{text(language, "Усі сеанси", "All showtimes")}</h2>
          </div>
          <span className="movie-count">{showtimeCount} {sessionWord(showtimeCount, language)}</span>
        </div>

        <div className="film-date-list">
          {dateGroups.map(({ date, screenings }) => (
            <section className="film-date-group" key={date}>
              <header>
                <p>{shortWeekday(date, language)}</p>
                <h3>{longDate(fromLocalIso(date), language)}</h3>
              </header>
              <div className="film-date-cinemas">
                {screenings.map(({ screening, showtimes }) => (
                  <div className="film-cinema-row" key={`${date}-${screening.provider}-${screening.cinema}-${screening.languageType}`}>
                    <div className="film-cinema-copy">
                      <span className="provider-badge" data-provider={screening.provider}>{screening.provider}</span>
                      <h4>{screening.cinema}</h4>
                      <p>{screening.address}</p>
                      <span className="language-badge">{languageLabel(screening.languageType, language)}</span>
                    </div>
                    <div className="showtimes" aria-label={`${text(language, "Сеанси", "Showtimes at")} ${screening.cinema}`}>
                      {showtimes.map((showtime) => (
                        <a
                          href={showtime.bookingUrl}
                          data-booking-link=""
                          key={showtime.sessionId}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`${movie.title}, ${screening.cinema}, ${showtime.time}${showtime.priceFrom !== undefined ? `, ${priceFromLabel(showtime.priceFrom, language)}` : ""}. ${text(language, "Відкрити бронювання цього сеансу", "Open booking for this showtime")}`}
                        >
                          <span className="showtime-main"><span>{showtime.time}</span></span>
                          {showtime.priceFrom !== undefined && <span className="showtime-price">{priceFromLabel(showtime.priceFrom, language)}</span>}
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>

      <PricingNote language={language} />
      <footer className="footer">
        <p><span className="status-dot" aria-hidden="true" />{text(language, "Живий репертуар", "Live repertoire")} · {updatedTime(schedule!.updatedAt, language)}</p>
        <p>{text(language, "Кожна година відкриває офіційне бронювання саме обраного сеансу.", "Every time button opens the official booking page for that exact showtime.")}</p>
      </footer>
    </main>
  );
}

export function CineDayApp() {
  const [language, setLanguage] = useState<AudienceLanguage>(readLanguage);
  const [city, setCity] = useState<CityId>(readCity);
  const [themePreference, setThemePreference] = useState<ThemePreference>(readThemePreference);
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const filmRoute = useMemo(() => parseFilmPath(path), [path]);

  useAnalytics({ path, language, city, enabled: !filmRoute && path !== "/admin" });

  useEffect(() => {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    window.localStorage.setItem(CITY_STORAGE_KEY, city);
  }, [city]);

  useEffect(() => {
    if (path === "/admin" || filmRoute) return;
    const isRepertoire = path === "/repertuar";
    const title = language === "uk"
      ? `${isRepertoire ? "Репертуар українською" : "Кіно українською сьогодні"} у ${cityLocative(city, language)} — Кінодень`
      : `${isRepertoire ? "English-language cinema repertoire" : "English-language cinema today"} in ${cityName(city, language)} — CineDay`;
    const description = language === "uk"
      ? `Актуальні фільми та сеанси українською у кінотеатрах ${cityLocative(city, language)} з переходом до офіційного бронювання.`
      : `Current English-language films and showtimes in ${cityName(city, language)}, with direct links to official booking.`;
    const canonicalPath = isRepertoire ? "/repertuar" : "/";
    const canonicalUrl = `${window.location.origin}${canonicalPath}`;
    const socialImage = `${window.location.origin}/og-pastel.png`;
    document.title = title;
    setMetaContent("name", "description", description);
    setMetaContent("property", "og:type", "website");
    setMetaContent("property", "og:locale", language === "uk" ? "uk_UA" : "en_GB");
    setMetaContent("property", "og:title", title);
    setMetaContent("property", "og:description", description);
    setMetaContent("property", "og:url", canonicalUrl);
    setMetaContent("property", "og:image", socialImage);
    setMetaContent("name", "twitter:title", title);
    setMetaContent("name", "twitter:description", description);
    setMetaContent("name", "twitter:image", socialImage);
    setMetaContent("name", "twitter:card", "summary_large_image");
    setCanonicalLink(canonicalUrl);
  }, [city, filmRoute, language, path]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const resolved = themePreference === "system"
        ? (media.matches ? "dark" : "light")
        : themePreference;
      document.documentElement.dataset.theme = resolved;
      document.documentElement.dataset.themePreference = themePreference;
      document.documentElement.style.colorScheme = resolved;
      const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (themeColor) themeColor.content = resolved === "dark" ? "#0f1b29" : "#edf3f8";
    };

    window.localStorage.setItem(THEME_STORAGE_KEY, themePreference);
    applyTheme();
    if (themePreference === "system") media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [themePreference]);

  if (path === "/admin") return <AdminPage />;

  if (filmRoute) {
    return (
      <FilmDetailPage
        movieId={filmRoute.movieId}
        language={language}
        city={city}
        themePreference={themePreference}
        onLanguageChange={setLanguage}
        onCityChange={setCity}
        onThemePreferenceChange={setThemePreference}
      />
    );
  }

  return path === "/repertuar"
    ? <RepertoirePage language={language} city={city} themePreference={themePreference} onLanguageChange={setLanguage} onCityChange={setCity} onThemePreferenceChange={setThemePreference} />
    : <SchedulePage language={language} city={city} themePreference={themePreference} onLanguageChange={setLanguage} onCityChange={setCity} onThemePreferenceChange={setThemePreference} />;
}
