import {
  getSchedule,
  InvalidScheduleDateError,
  InvalidScheduleLanguageError,
  parseAudienceLanguage,
  parseRequestedDates,
} from "../../server/schedule-service.ts";

export default async function schedule(request: Request) {
  try {
    const url = new URL(request.url);
    const dates = parseRequestedDates(url.searchParams.get("dates"));
    const language = parseAudienceLanguage(url.searchParams.get("language"));
    const result = await getSchedule(dates, language);

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=3600",
        "X-CineDay-Runtime": "edge",
      },
    });
  } catch (error) {
    const isInvalidRequest = error instanceof InvalidScheduleDateError || error instanceof InvalidScheduleLanguageError;
    return new Response(JSON.stringify({
      error: isInvalidRequest ? error.message : "Не вдалося оновити живий розклад. Спробуйте ще раз.",
    }), {
      status: isInvalidRequest ? 400 : 502,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-CineDay-Runtime": "edge",
      },
    });
  }
}
