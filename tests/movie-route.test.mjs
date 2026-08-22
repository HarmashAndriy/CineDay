import assert from "node:assert/strict";
import test from "node:test";
import { movieMetadata } from "../app/movie-metadata.ts";
import { moviePath, parseFilmPath } from "../app/movie-route.ts";
import { parseAnalyticsPayload } from "../server/analytics-store.ts";

const movie = {
  id: "movie-list-id",
  detailId: "movie-abc123",
  title: "Щенячий патруль: Динофільм",
  posterEyebrow: "Cinema City",
  posterTitle: "Щенячий патруль: Динофільм",
  posterTone: "dragon",
  posterUrl: "https://example.com/poster.jpg",
  genre: "Анімація",
  runtime: "1 год 32 хв",
  screenings: [],
};

test("builds and parses a descriptive localized film URL", () => {
  const path = moviePath(movie, "uk", "warsaw");
  assert.match(path, /^\/uk\/warsaw\/film\//);
  assert.match(path, /--movie-abc123$/);
  assert.deepEqual(parseFilmPath(path), {
    language: "uk",
    city: "warsaw",
    movieId: "movie-abc123",
  });
  assert.deepEqual(parseFilmPath("/film/movie-abc123"), { movieId: "movie-abc123" });
});

test("creates film-specific metadata from the displayed movie", () => {
  const metadata = movieMetadata(movie, "uk", "warsaw");
  assert.equal(metadata.title, "Щенячий патруль: Динофільм — Кінодень");
  assert.match(metadata.description, /Щенячий патруль/);
  assert.equal(metadata.image, movie.posterUrl);
  assert.equal(parseFilmPath(metadata.path)?.movieId, movie.detailId);
});

test("accepts a film title with the analytics event", () => {
  const path = moviePath(movie, "uk", "warsaw");
  const payload = parseAnalyticsPayload({
    event: "pageview",
    visitorId: "visitor-1234567890",
    path,
    pageTitle: "Щенячий патруль: Динофільм",
    language: "uk",
    city: "warsaw",
    device: "mobile",
    referrer: "direct",
  });
  assert.equal(payload?.path, path);
  assert.equal(payload?.pageTitle, "Щенячий патруль: Динофільм");
});
