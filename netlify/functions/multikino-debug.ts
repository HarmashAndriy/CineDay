const MULTIKINO_API = "https://www.multikino.pl/api/microservice";

function cookieDetails(response: Response) {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  const values = typeof headers.getSetCookie === "function"
    ? headers.getSetCookie()
    : [headers.get("set-cookie") ?? ""];
  const joined = values.join(",");
  const names = [...joined.matchAll(/(?:^|,\s*)([\w-]+)=/g)].map((match) => match[1]);
  const cookies = values
    .flatMap((value) => value.split(/,(?=\s*[\w-]+=)/))
    .map((value) => value.split(";", 1)[0]?.trim())
    .filter(Boolean)
    .join("; ");

  return {
    cookies,
    names,
    getSetCookieSupported: typeof headers.getSetCookie === "function",
  };
}

function tomorrowInWarsaw() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1));
  return tomorrow.toISOString().slice(0, 10);
}

export async function handler() {
  try {
    const authResponse = await fetch(`${MULTIKINO_API}/auth/token`, {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    const cookie = cookieDetails(authResponse);
    const diagnostics: Record<string, unknown> = {
      runtime: process.version,
      authStatus: authResponse.status,
      authContentType: authResponse.headers.get("content-type"),
      cookieNames: cookie.names,
      getSetCookieSupported: cookie.getSetCookieSupported,
      microservicesTokenPresent: cookie.cookies.includes("microservicesToken="),
    };

    if (authResponse.ok && diagnostics.microservicesTokenPresent) {
      const query = new URLSearchParams({
        showingDate: tomorrowInWarsaw(),
        minEmbargoLevel: "2",
        includesSession: "true",
        includeSessionAttributes: "true",
      });
      const showingResponse = await fetch(`${MULTIKINO_API}/showings/cinemas/0052/films?${query}`, {
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Cookie: cookie.cookies,
        },
      });
      diagnostics.showingStatus = showingResponse.status;
      diagnostics.showingContentType = showingResponse.headers.get("content-type");
    }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      body: JSON.stringify(diagnostics),
    };
  } catch (error) {
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      body: JSON.stringify({
        runtime: process.version,
        errorName: error instanceof Error ? error.name : "UnknownError",
        errorMessage: error instanceof Error ? error.message : "Unknown error",
      }),
    };
  }
}
