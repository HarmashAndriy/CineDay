import { getRepertoire, parseAudienceLanguage } from "../../server/schedule-service";

type NetlifyEvent = {
  queryStringParameters?: Record<string, string | undefined> | null;
};

export async function handler(event: NetlifyEvent) {
  try {
    const language = parseAudienceLanguage(event.queryStringParameters?.language);
    const repertoire = await getRepertoire(language);
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60",
        "Netlify-CDN-Cache-Control": "public, durable, s-maxage=600, stale-while-revalidate=3600",
      },
      body: JSON.stringify(repertoire),
    };
  } catch {
    return {
      statusCode: 502,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
      body: JSON.stringify({
        error: "Не вдалося оновити весь репертуар. Спробуйте ще раз.",
      }),
    };
  }
}
