import type { Config } from "@netlify/functions";

type TravelLeg = { id?: unknown; origin?: unknown; destination?: unknown; departureTime?: unknown; arrivalTime?: unknown };
type Coordinate = { lat: number; lon: number };
type Itinerary = { duration?: number; startTime?: string; endTime?: string };

const TRANSITOUS = "https://api.transitous.org";
const USER_AGENT = "Campus/1.0 (+https://campus-assistant-vistula.netlify.app)";
const responseHeaders = { "Content-Type":"application/json; charset=utf-8", "Cache-Control":"private, max-age=600" };
const geocodeCache = new Map<string, {expires:number; value:Coordinate}>();
const routeCache = new Map<string, {expires:number; value:{minutes:number}}>();

function validText(value: unknown): value is string { return typeof value === "string" && value.trim().length >= 3 && value.length <= 300; }
function validTime(value: unknown) { return value === undefined || (typeof value === "string" && Number.isFinite(new Date(value).getTime())); }
function trimCache<T>(cache: Map<string,T>) { if (cache.size > 500) cache.delete(cache.keys().next().value!); }

async function transitousFetch(url: URL) {
  return fetch(url, {headers:{"User-Agent":USER_AGENT,"Referer":"https://campus-assistant-vistula.netlify.app/","Accept":"application/json"},signal:AbortSignal.timeout(12000)});
}

async function resolvePlace(value: string): Promise<Coordinate> {
  const coordinate = value.trim().match(/^(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (coordinate) {
    const lat = Number(coordinate[1]); const lon = Number(coordinate[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return {lat,lon};
  }
  const key = value.trim().toLocaleLowerCase("en");
  const cached = geocodeCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.value;
  const url = new URL("/api/v1/geocode",TRANSITOUS);
  url.searchParams.set("text",value.trim()); url.searchParams.set("language","en,pl"); url.searchParams.set("numResults","1");
  const response = await transitousFetch(url);
  const matches = await response.json().catch(() => []) as Array<{lat?:number;lon?:number}>;
  const first = matches[0];
  if (!response.ok || !Number.isFinite(first?.lat) || !Number.isFinite(first?.lon)) throw new Error("Address not found");
  const resolved = {lat:first.lat!,lon:first.lon!};
  trimCache(geocodeCache); geocodeCache.set(key,{expires:Date.now()+86400000,value:resolved});
  return resolved;
}

async function computeLeg(leg: TravelLeg) {
  const id = typeof leg.id === "string" ? leg.id.slice(0,200) : "route";
  if (!validText(leg.origin) || !validText(leg.destination) || !validTime(leg.departureTime) || !validTime(leg.arrivalTime) || (leg.departureTime && leg.arrivalTime)) return {id,error:"Invalid route request"};
  try {
    const [origin,destination] = await Promise.all([resolvePlace(leg.origin),resolvePlace(leg.destination)]);
    const time = String(leg.departureTime || leg.arrivalTime || new Date().toISOString());
    const arriveBy = Boolean(leg.arrivalTime);
    const key = `${origin.lat},${origin.lon}|${destination.lat},${destination.lon}|${time}|${arriveBy}`;
    const cached = routeCache.get(key);
    if (cached && cached.expires > Date.now()) return {id,...cached.value,source:"transitous"};
    const url = new URL("/api/v6/plan",TRANSITOUS);
    url.searchParams.set("fromPlace",`${origin.lat},${origin.lon}`);
    url.searchParams.set("toPlace",`${destination.lat},${destination.lon}`);
    url.searchParams.set("time",time);
    url.searchParams.set("arriveBy",String(arriveBy));
    url.searchParams.set("timetableView","false");
    url.searchParams.set("numItineraries","1");
    url.searchParams.set("maxItineraries","1");
    url.searchParams.set("searchWindow","900");
    url.searchParams.set("maxDirectTime","1");
    url.searchParams.set("detailedLegs","false");
    url.searchParams.set("realtimeMode","REALTIME");
    url.searchParams.set("language","en,pl");
    url.searchParams.set("timeout","10");
    const response = await transitousFetch(url);
    const payload = await response.json().catch(() => ({})) as {itineraries?:Itinerary[]};
    const itineraries = (payload.itineraries || []).filter(item => Number.isFinite(item.duration) && item.duration! > 0);
    const best = itineraries.sort((a,b) => arriveBy
      ? new Date(b.startTime || 0).getTime() - new Date(a.startTime || 0).getTime()
      : new Date(a.endTime || 0).getTime() - new Date(b.endTime || 0).getTime())[0];
    if (!response.ok || !best?.duration) throw new Error("No public transport route found");
    const value = {minutes:Math.max(1,Math.ceil(best.duration/60))};
    trimCache(routeCache); routeCache.set(key,{expires:Date.now()+900000,value});
    return {id,...value,source:"transitous"};
  } catch { return {id,error:"No public transport route found"}; }
}

export default async function travelTime(request: Request) {
  if (request.method !== "POST") return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers:{...responseHeaders,Allow:"POST"}});
  try {
    const body = await request.json() as {legs?:TravelLeg[]};
    if (!Array.isArray(body.legs) || body.legs.length < 1 || body.legs.length > 12) return new Response(JSON.stringify({error:"Send between 1 and 12 route legs."}),{status:400,headers:responseHeaders});
    const routes = await Promise.all(body.legs.map(computeLeg));
    return new Response(JSON.stringify({routes}),{status:200,headers:responseHeaders});
  } catch { return new Response(JSON.stringify({error:"The route could not be calculated."}),{status:400,headers:responseHeaders}); }
}

export const config: Config = {path:"/api/travel-time",rateLimit:{windowLimit:30,windowSize:60,aggregateBy:["ip","domain"]}};
