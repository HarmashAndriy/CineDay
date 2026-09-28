export type TravelLegRequest = { id: string; origin: string; destination: string; departureTime?: string; arrivalTime?: string };
export type TravelLegResult = { id: string; minutes?: number; distanceMeters?: number; error?: string };

export function assessHomeBreak(gapMinutes: number, toHomeMinutes: number, toUniversityMinutes: number, minimumHomeMinutes = 60) {
  const roundTripMinutes = Math.max(0, toHomeMinutes) + Math.max(0, toUniversityMinutes);
  const homeMinutes = Math.max(0, gapMinutes - roundTripMinutes);
  return { roundTripMinutes, homeMinutes, worthGoingHome: homeMinutes >= minimumHomeMinutes };
}

export async function fetchTravelTimes(legs: TravelLegRequest[], signal?: AbortSignal) {
  if (!legs.length) return [];
  const response = await fetch("/api/travel-time", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ legs }),
    signal,
  });
  const payload = await response.json().catch(() => ({})) as { routes?: TravelLegResult[]; error?: string };
  if (!response.ok) throw new Error(payload.error || "Live travel time is unavailable.");
  return payload.routes || [];
}
