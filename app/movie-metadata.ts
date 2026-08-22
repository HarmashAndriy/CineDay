import type { AudienceLanguage, CityId, Movie } from "./schedule-types";
import { moviePath } from "./movie-route.ts";

function sentenceCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function movieDescription(movie: Movie, language: AudienceLanguage) {
  if (movie.description) return sentenceCase(movie.description);
  if (language === "en") {
    return `An official synopsis has not yet been published in the available sources. “${movie.title}” is listed as ${movie.genre.toLocaleLowerCase("en-GB")}, with a runtime of ${movie.runtime}. All currently available English-language showtimes are collected below.`;
  }
  return `Офіційний синопсис поки не опублікований у доступних джерелах. «${movie.title}» — ${movie.genre.toLocaleLowerCase("uk-UA")}, тривалість: ${movie.runtime}. Нижче зібрані всі актуальні сеанси українською.`;
}

export function movieMetadata(movie: Movie, language: AudienceLanguage, city: CityId) {
  return {
    title: `${movie.title} — ${language === "uk" ? "Кінодень" : "CineDay"}`,
    description: movieDescription(movie, language),
    path: moviePath(movie, language, city),
    image: movie.posterUrl,
  };
}
