import { useState } from "react";
import { taggedUrl } from "./acquisition";
import type { AudienceLanguage } from "./schedule-types";

export function ShareFilm({ path, language, title }: { path: string; language: AudienceLanguage; title: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  async function share() {
    const url = taggedUrl(path, window.location.origin, "share");
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setStatus("failed");
    }
  }
  const uk = language === "uk";
  return <div>
    <button type="button" className="empty-state-link" onClick={() => void share()}>{uk ? "Поділитися фільмом" : "Share film"}</button>
    <span role="status">{status === "copied" ? (uk ? " Посилання скопійовано" : " Link copied") : status === "failed" ? (uk ? " Не вдалося поділитися" : " Sharing failed") : ""}</span>
  </div>;
}
