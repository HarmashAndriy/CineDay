import type { Config } from "@netlify/functions";

type TravelLeg = { id?: unknown; origin?: unknown; destination?: unknown; departureTime?: unknown; arrivalTime?: unknown };
const responseHeaders = { "Content-Type":"application/json; charset=utf-8", "Cache-Control":"private, max-age=300" };

function validText(value: unknown): value is string { return typeof value === "string" && value.trim().length >= 3 && value.length <= 300; }
function validTime(value: unknown) { return value === undefined || (typeof value === "string" && Number.isFinite(new Date(value).getTime())); }

async function computeLeg(leg: TravelLeg, apiKey: string) {
  const id = typeof leg.id === "string" ? leg.id.slice(0,200) : "route";
  if (!validText(leg.origin) || !validText(leg.destination) || !validTime(leg.departureTime) || !validTime(leg.arrivalTime) || (leg.departureTime && leg.arrivalTime)) return {id,error:"Invalid route request"};
  const body = {
    origin:{address:leg.origin.trim()}, destination:{address:leg.destination.trim()}, travelMode:"TRANSIT", languageCode:"en", units:"METRIC",
    ...(leg.departureTime ? {departureTime:leg.departureTime} : {}), ...(leg.arrivalTime ? {arrivalTime:leg.arrivalTime} : {}),
  };
  const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes",{method:"POST",headers:{"Content-Type":"application/json","X-Goog-Api-Key":apiKey,"X-Goog-FieldMask":"routes.duration,routes.distanceMeters"},body:JSON.stringify(body)});
  const payload = await response.json().catch(() => ({})) as {routes?:Array<{duration?:string;distanceMeters?:number}>;error?:{message?:string}};
  const duration = payload.routes?.[0]?.duration;
  if (!response.ok || !duration) return {id,error:payload.error?.message || "No public transport route found"};
  const seconds = Number(duration.replace(/s$/, ""));
  return {id,minutes:Math.max(1,Math.ceil(seconds/60)),distanceMeters:payload.routes?.[0]?.distanceMeters};
}

export default async function travelTime(request: Request) {
  if (request.method !== "POST") return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers:{...responseHeaders,Allow:"POST"}});
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) return new Response(JSON.stringify({error:"Live routes are waiting for the Google Maps API key."}),{status:503,headers:responseHeaders});
  try {
    const body = await request.json() as {legs?:TravelLeg[]};
    if (!Array.isArray(body.legs) || body.legs.length < 1 || body.legs.length > 12) return new Response(JSON.stringify({error:"Send between 1 and 12 route legs."}),{status:400,headers:responseHeaders});
    const routes = await Promise.all(body.legs.map(leg => computeLeg(leg,apiKey)));
    return new Response(JSON.stringify({routes}),{status:200,headers:responseHeaders});
  } catch { return new Response(JSON.stringify({error:"The route could not be calculated."}),{status:400,headers:responseHeaders}); }
}

export const config: Config = {path:"/api/travel-time",rateLimit:{windowLimit:30,windowSize:60,aggregateBy:["ip","domain"]}};
