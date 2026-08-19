const MULTIKINO_API = "https://www.multikino.pl/api/microservice";
const MULTIKINO_ORIGIN = "https://www.multikino.pl";
const BROWSER_HEADERS = {
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "pl-PL,pl;q=0.9,en;q=0.8",
  Origin: MULTIKINO_ORIGIN,
  Referer: `${MULTIKINO_ORIGIN}/`,
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
};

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
    let authResponse = await fetch(`${MULTIKINO_API}/auth/token`, {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    let cookie = cookieDetails(authResponse);
    const diagnostics: Record<string, unknown> = {
      runtime: process.version,
      authStatus: authResponse.status,
      authContentType: authResponse.headers.get("content-type"),
      cookieNames: cookie.names,
      getSetCookieSupported: cookie.getSetCookieSupported,
      microservicesTokenPresent: cookie.cookies.includes("microservicesToken="),
    };

    if (!authResponse.ok) {
      authResponse = await fetch(`${MULTIKINO_API}/auth/token`, {
        method: "POST",
        headers: BROWSER_HEADERS,
      });
      cookie = cookieDetails(authResponse);
      diagnostics.browserAuthStatus = authResponse.status;
      diagnostics.browserCookieNames = cookie.names;
      diagnostics.browserTokenPresent = cookie.cookies.includes("microservicesToken=");
    }

    if (!authResponse.ok) {
      const landingResponse = await fetch(MULTIKINO_ORIGIN, {
        headers: {
          ...BROWSER_HEADERS,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
      });
      const landingCookie = cookieDetails(landingResponse);
      diagnostics.landingStatus = landingResponse.status;
      diagnostics.landingCookieNames = landingCookie.names;

      authResponse = await fetch(`${MULTIKINO_API}/auth/token`, {
        method: "POST",
        headers: {
          ...BROWSER_HEADERS,
          Cookie: landingCookie.cookies,
        },
      });
      cookie = cookieDetails(authResponse);
      diagnostics.bootstrappedAuthStatus = authResponse.status;
      diagnostics.bootstrappedCookieNames = cookie.names;
      diagnostics.bootstrappedTokenPresent = cookie.cookies.includes("microservicesToken=");
    }

    if (authResponse.ok && cookie.cookies.includes("microservicesToken=")) {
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
