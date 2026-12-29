import type { AudienceLanguage } from "./schedule-types";

export function SponsorBanner({ language }: { language: AudienceLanguage }) {
  const name = import.meta.env.VITE_SPONSOR_NAME?.trim();
  const rawUrl = import.meta.env.VITE_SPONSOR_URL?.trim();
  const message = import.meta.env.VITE_SPONSOR_MESSAGE?.trim();
  if (!name || !rawUrl) return null;
  let url: URL;
  try { url = new URL(rawUrl); } catch { return null; }
  if (url.protocol !== "https:") return null;

  return <aside aria-label={language === "uk" ? "Реклама" : "Advertisement"} style={{
    margin: "16px 0", padding: "14px 18px", border: "1px solid currentColor",
    borderRadius: 14, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12,
  }}>
    <div style={{ flex: "1 1 200px" }}>
      <small style={{ display: "block", opacity: 0.7 }}>{language === "uk" ? "Реклама · Партнер" : "Advertisement · Partner"}</small>
      <strong>{name}</strong>
      {message && <div>{message}</div>}
    </div>
    <a href={url.href} target="_blank" rel="sponsored noopener noreferrer">
      {language === "uk" ? "Дізнатися більше" : "Learn more"} ↗
    </a>
  </aside>;
}
