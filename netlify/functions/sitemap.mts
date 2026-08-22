import type { Config } from "@netlify/functions";
import { moviePath } from "../../app/movie-route";
import type { AudienceLanguage, CityId } from "../../app/schedule-types";
import { getRepertoire } from "../../server/schedule-service";

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export default async function sitemap(request: Request) {
  const origin = new URL(request.url).origin;
  const combinations: Array<{ language: AudienceLanguage; city: CityId }> = [
    { language: "uk", city: "warsaw" },
    { language: "uk", city: "krakow" },
    { language: "en", city: "warsaw" },
    { language: "en", city: "krakow" },
  ];
  const results = await Promise.allSettled(combinations.map(async ({ language, city }) => ({
    language,
    city,
    repertoire: await getRepertoire(language, city),
  })));

  const urls = new Map<string, string>();
  urls.set(`${origin}/`, new Date().toISOString().slice(0, 10));
  urls.set(`${origin}/repertuar`, new Date().toISOString().slice(0, 10));
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    const { city, language, repertoire } = result.value;
    const lastModified = repertoire.updatedAt.slice(0, 10);
    for (const movie of repertoire.movies) {
      urls.set(`${origin}${moviePath(movie, language, city)}`, lastModified);
    }
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...urls]
    .map(([loc, lastmod]) => `  <url><loc>${escapeXml(loc)}</loc><lastmod>${lastmod}</lastmod></url>`)
    .join("\n")}\n</urlset>\n`;
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Netlify-CDN-Cache-Control": "public, durable, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}

export const config: Config = {
  path: "/sitemap.xml",
};
