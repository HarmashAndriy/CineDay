// Keep only a bounded campaign label, never the full landing URL.
export function campaignSource(search: string): string | null {
  const source = new URLSearchParams(search).get("utm_source")?.trim().toLowerCase();
  return source && /^[a-z0-9][a-z0-9-]{0,39}$/.test(source) ? `campaign-${source}` : null;
}

export function taggedUrl(path: string, origin: string, source: string) {
  const url = new URL(path, origin);
  url.searchParams.set("utm_source", source);
  url.searchParams.set("utm_medium", "social");
  return url.toString();
}
