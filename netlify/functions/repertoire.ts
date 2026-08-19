import {
  getRepertoire,
  InvalidScheduleCityError,
  InvalidScheduleLanguageError,
  parseAudienceLanguage,
  parseCity,
} from "../../server/schedule-service";

type NetlifyEvent = {
  queryStringParameters?: Record<string, string | undefined> | null;
};

export async function handler(event: NetlifyEvent) {
  try {
    const language = parseAudienceLanguage(event.queryStringParameters?.language);
    const city = parseCity(event.queryStringParameters?.city);
    const repertoire = await getRepertoire(language, city);
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60",
        "Netlify-CDN-Cache-Control": "public, durable, s-maxage=600, stale-while-revalidate=3600",
      },
      body: JSON.stringify(repertoire),
    };
  } catch (error) {
    const isInvalidRequest = error instanceof InvalidScheduleLanguageError
      || error instanceof InvalidScheduleCityError;
    return {
      statusCode: isInvalidRequest ? 400 : 502,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
      body: JSON.stringify({
        error: isInvalidRequest ? error.message : "Не вдалося оновити весь репертуар. Спробуйте ще раз.",
      }),
    };
  }
}
