import { getRepertoire, parseAudienceLanguage } from "../../server/schedule-service.ts";

export default async function repertoire(request: Request) {
  try {
    const url = new URL(request.url);
    const language = parseAudienceLanguage(url.searchParams.get("language"));
    const result = await getRepertoire(language);

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60, s-maxage=600, stale-while-revalidate=3600",
        "X-CineDay-Runtime": "edge",
      },
    });
  } catch {
    return new Response(JSON.stringify({
      error: "Не вдалося оновити весь репертуар. Спробуйте ще раз.",
    }), {
      status: 502,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-CineDay-Runtime": "edge",
      },
    });
  }
}
