import type { AudienceLanguage, CityId, Movie } from "./schedule-types";

const MOVIE_ID_PATTERN = "movie-[a-z0-9]{1,32}";

export function movieSlug(title: string) {
  return title
    .normalize("NFKD")
    .toLocaleLowerCase("uk-UA")
    .replace(/\p{M}/gu, "")
    .replace(/[’'`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90) || "film";
}

export function moviePath(
  movie: Pick<Movie, "detailId" | "title">,
  language: AudienceLanguage,
  city: CityId,
) {
  return `/${language}/${city}/film/${encodeURIComponent(movieSlug(movie.title))}--${movie.detailId}`;
}

export function parseFilmPath(pathname: string): {
  movieId: string;
  language?: AudienceLanguage;
  city?: CityId;
} | null {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // Keep the original path so malformed URLs safely fail to match.
  }

  const localized = path.match(new RegExp(`^/(uk|en)/(warsaw|krakow)/film/(?:.*--)?(${MOVIE_ID_PATTERN})/?$`, "i"));
  if (localized) {
    return {
      language: localized[1].toLowerCase() as AudienceLanguage,
      city: localized[2].toLowerCase() as CityId,
      movieId: localized[3].toLowerCase(),
    };
  }

  const legacy = path.match(new RegExp(`^/film/(?:.*--)?(${MOVIE_ID_PATTERN})/?$`, "i"));
  return legacy ? { movieId: legacy[1].toLowerCase() } : null;
}

export function isTrackablePath(pathname: string) {
  return pathname === "/" || pathname === "/repertuar" || Boolean(parseFilmPath(pathname));
}
