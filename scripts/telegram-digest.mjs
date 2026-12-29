import { moviePath } from "../app/movie-route.ts";
import { taggedUrl } from "../app/acquisition.ts";

const origin = "https://kinoden.netlify.app";
const language = process.env.DIGEST_LANGUAGE === "en" ? "en" : "uk";
const city = process.env.DIGEST_CITY === "krakow" ? "krakow" : "warsaw";
const response = await fetch(`${origin}/api/repertoire?${new URLSearchParams({ language, city })}`);
if (!response.ok) throw new Error(`Repertoire unavailable: ${response.status}`);
const data = await response.json();
const now = Date.now();
const films = data.movies
  .map(movie => ({ movie, first: movie.screenings.flatMap(s => s.showtimes)
    .filter(s => Date.parse(s.startsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0] }))
  .filter(item => item.first)
  .sort((a, b) => Date.parse(a.first.startsAt) - Date.parse(b.first.startsAt))
  .slice(0, 6);
if (!films.length) throw new Error("No upcoming screenings found");
const dateFormat = new Intl.DateTimeFormat(language === "uk" ? "uk-UA" : "en-GB", {
  timeZone: "Europe/Warsaw", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});
const cityName = city === "krakow" ? (language === "uk" ? "Краків" : "Kraków") : (language === "uk" ? "Варшава" : "Warsaw");
const heading = language === "uk" ? `КіноДень · Найближчі сеанси · ${cityName}` : `Cineday · Upcoming screenings · ${cityName}`;
const lines = films.map(({ movie, first }) =>
  `${movie.title} · ${dateFormat.format(new Date(first.startsAt))}\n${taggedUrl(moviePath(movie, language, city), origin, "telegram")}`);
const message = [heading, ...lines, taggedUrl("/repertuar", origin, "telegram")].join("\n\n");
if (process.env.TELEGRAM_SEND !== "1") {
  console.log(message);
} else {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) throw new Error("Telegram credentials are not configured");
  const result = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text: message, link_preview_options: { is_disabled: true } }),
  });
  if (!result.ok) throw new Error(`Telegram delivery failed (${result.status})`);
  console.log("Digest published");
}
