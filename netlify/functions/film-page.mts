import type { Config } from "@netlify/functions";
import { movieMetadata } from "../../app/movie-metadata";
import { parseFilmPath } from "../../app/movie-route";
import { getRepertoire } from "../../server/schedule-service";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function setMeta(html: string, attribute: "name" | "property", key: string, content?: string) {
  const pattern = new RegExp(`<meta\\s+${attribute}=["']${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*>`, "i");
  if (!content) return html.replace(pattern, "");
  const tag = `<meta ${attribute}="${escapeHtml(key)}" content="${escapeHtml(content)}" />`;
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace("</head>", `    ${tag}\n  </head>`);
}

function setCanonical(html: string, href: string) {
  const tag = `<link rel="canonical" href="${escapeHtml(href)}" />`;
  const pattern = /<link\s+rel=["']canonical["'][^>]*>/i;
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace("</head>", `    ${tag}\n  </head>`);
}

function setTitle(html: string, title: string) {
  return html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
}

export default async function filmPage(request: Request) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  const url = new URL(request.url);
  const isRepertoirePage = url.pathname === "/repertuar";
  const route = parseFilmPath(url.pathname);
  if (!route && !isRepertoirePage) return new Response("Not found", { status: 404 });

  const indexResponse = await fetch(new URL("/index.html", url.origin), {
    headers: { Accept: "text/html" },
  });
  if (!indexResponse.ok) return new Response("Site shell unavailable", { status: 503 });
  let html = await indexResponse.text();
  let responseStatus = 200;

  if (isRepertoirePage) {
    const title = "Репертуар кіно українською у Варшаві й Кракові — Кінодень";
    const description = "Усі актуальні фільми та сеанси українською у кінотеатрах Варшави й Кракова з переходом до офіційного бронювання.";
    const canonicalUrl = `${url.origin}/repertuar`;
    html = setTitle(html, title);
    html = setMeta(html, "name", "description", description);
    html = setMeta(html, "property", "og:title", title);
    html = setMeta(html, "property", "og:description", description);
    html = setMeta(html, "property", "og:url", canonicalUrl);
    html = setMeta(html, "name", "twitter:title", title);
    html = setMeta(html, "name", "twitter:description", description);
    html = setCanonical(html, canonicalUrl);
    return new Response(request.method === "HEAD" ? null : html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Netlify-CDN-Cache-Control": "public, durable, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  }

  if (!route) return new Response("Not found", { status: 404 });

  try {
    const candidates = route.language && route.city
      ? [{ language: route.language, city: route.city }]
      : [
          { language: "uk" as const, city: "warsaw" as const },
          { language: "uk" as const, city: "krakow" as const },
          { language: "en" as const, city: "warsaw" as const },
          { language: "en" as const, city: "krakow" as const },
        ];
    let match: Awaited<ReturnType<typeof getRepertoire>>["movies"][number] | undefined;
    let matchLanguage = candidates[0].language;
    let matchCity = candidates[0].city;
    for (const candidate of candidates) {
      const repertoire = await getRepertoire(candidate.language, candidate.city);
      match = repertoire.movies.find((item) => item.detailId === route.movieId);
      if (match) {
        matchLanguage = candidate.language;
        matchCity = candidate.city;
        break;
      }
    }

    if (match) {
      const metadata = movieMetadata(match, matchLanguage, matchCity);
      const canonicalUrl = `${url.origin}${metadata.path}`;
      if (!route.language || !route.city) return Response.redirect(canonicalUrl, 301);
      html = setTitle(html, metadata.title);
      html = setMeta(html, "name", "description", metadata.description);
      html = setMeta(html, "property", "og:type", "video.movie");
      html = setMeta(html, "property", "og:locale", matchLanguage === "uk" ? "uk_UA" : "en_GB");
      html = setMeta(html, "property", "og:title", metadata.title);
      html = setMeta(html, "property", "og:description", metadata.description);
      html = setMeta(html, "property", "og:url", canonicalUrl);
      html = setMeta(html, "property", "og:image", metadata.image);
      html = setMeta(html, "property", "og:image:width", undefined);
      html = setMeta(html, "property", "og:image:height", undefined);
      html = setMeta(html, "property", "og:image:alt", metadata.image ? match.title : undefined);
      html = setMeta(html, "name", "twitter:card", metadata.image ? "summary_large_image" : "summary");
      html = setMeta(html, "name", "twitter:title", metadata.title);
      html = setMeta(html, "name", "twitter:description", metadata.description);
      html = setMeta(html, "name", "twitter:image", metadata.image);
      html = setCanonical(html, canonicalUrl);
    } else {
      responseStatus = 404;
      html = setMeta(html, "name", "robots", "noindex, follow");
    }
  } catch {
    responseStatus = 503;
    html = setMeta(html, "name", "robots", "noindex, follow");
  }

  return new Response(request.method === "HEAD" ? null : html, {
    status: responseStatus,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Netlify-CDN-Cache-Control": "public, durable, s-maxage=600, stale-while-revalidate=3600",
    },
  });
}

export const config: Config = {
  path: ["/repertuar", "/film/*", "/:language/:city/film/*"],
};
