import {
  getSchedule,
  InvalidScheduleCityError,
  InvalidScheduleDateError,
  InvalidScheduleLanguageError,
  parseAudienceLanguage,
  parseCity,
  parseRequestedDates,
} from "../../server/schedule-service";

type NetlifyEvent = {
  queryStringParameters?: Record<string, string | undefined> | null;
};

export async function handler(event: NetlifyEvent) {
  try {
    const dates = parseRequestedDates(event.queryStringParameters?.dates);
    const language = parseAudienceLanguage(event.queryStringParameters?.language);
    const city = parseCity(event.queryStringParameters?.city);
    const schedule = await getSchedule(dates, language, city);
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60",
        "Netlify-CDN-Cache-Control": "public, durable, s-maxage=300, stale-while-revalidate=3600",
      },
      body: JSON.stringify(schedule),
    };
  } catch (error) {
    const isInvalidRequest = error instanceof InvalidScheduleDateError
      || error instanceof InvalidScheduleLanguageError
      || error instanceof InvalidScheduleCityError;
    return {
      statusCode: isInvalidRequest ? 400 : 502,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
      body: JSON.stringify({
        error: isInvalidRequest ? error.message : "Не вдалося оновити живий розклад. Спробуйте ще раз.",
      }),
    };
  }
}
