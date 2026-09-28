export type TravelLegRequest = { id: string; origin: string; destination: string; departureTime?: string; arrivalTime?: string };
export type TravelLegResult = { id: string; minutes?: number; source?: "transitous" | "estimate"; error?: string };

export function assessHomeBreak(gapMinutes: number, toHomeMinutes: number, toUniversityMinutes: number, minimumHomeMinutes = 60) {
  const roundTripMinutes = Math.max(0, toHomeMinutes) + Math.max(0, toUniversityMinutes);
  const homeMinutes = Math.max(0, gapMinutes - roundTripMinutes);
  return { roundTripMinutes, homeMinutes, worthGoingHome: homeMinutes >= minimumHomeMinutes };
}

export async function fetchTravelTimes(legs: TravelLegRequest[], fallbackMinutes: number, signal?: AbortSignal) {
  if (!legs.length) return [];
  const fallback = Math.max(1, Math.min(240, Math.round(fallbackMinutes || 45)));
  const cacheKey = `campus:travel:v2:${JSON.stringify(legs)}`;
  try {
    const cached = JSON.parse(sessionStorage.getItem(cacheKey) || "null") as {expires?:number;routes?:TravelLegResult[]} | null;
    if (cached?.expires && cached.expires > Date.now() && cached.routes) return cached.routes;
  } catch { /* A private browser mode may block session storage. */ }
  try {
    const response = await fetch("/api/travel-time", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ legs }),
      signal,
    });
    const payload = await response.json().catch(() => ({})) as { routes?: TravelLegResult[]; error?: string };
    if (!response.ok) throw new Error(payload.error || "Live travel time is unavailable.");
    const byId = new Map((payload.routes || []).map(route => [route.id,route]));
    const routes = legs.map(leg => {
      const route = byId.get(leg.id);
      return route?.minutes ? route : {id:leg.id,minutes:fallback,source:"estimate" as const,error:route?.error};
    });
    const allCalculated = routes.every(route => route.source === "transitous" && route.minutes);
    try { sessionStorage.setItem(cacheKey,JSON.stringify({expires:Date.now()+(allCalculated ? 900000 : 60000),routes})); } catch { /* Cache is optional. */ }
    return routes;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return legs.map(leg => ({id:leg.id,minutes:fallback,source:"estimate" as const,error:"Live route unavailable"}));
  }
}
