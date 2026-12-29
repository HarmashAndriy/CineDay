import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "react-loading-skeleton/dist/skeleton.css";
import "../app/globals.css";
import "../app/editorial.css";
import { CineDayApp } from "../app/CineDayApp";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const manifest = document.createElement("link");
manifest.rel = "manifest";
manifest.href = "/manifest.webmanifest";
document.head.appendChild(manifest);

function InstallPrompt() {
  const [offer, setOffer] = useState<InstallEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (location.pathname.startsWith("/admin") || matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone) return;
    try { if (Date.now() - Number(localStorage.getItem("kinoden:install-dismissed") || 0) < 14 * 86400000) return; } catch {}
    let timer: number | undefined;
    const show = () => { if (timer) clearTimeout(timer); timer = window.setTimeout(() => setVisible(true), 8000); };
    const before = (event: Event) => { event.preventDefault(); setOffer(event as InstallEvent); show(); };
    const installed = () => { if (timer) clearTimeout(timer); setVisible(false); };
    window.addEventListener("beforeinstallprompt", before);
    window.addEventListener("appinstalled", installed);
    if (ios) show();
    return () => { if (timer) clearTimeout(timer); window.removeEventListener("beforeinstallprompt", before); window.removeEventListener("appinstalled", installed); };
  }, []);
  function dismiss() { setVisible(false); try { localStorage.setItem("kinoden:install-dismissed", String(Date.now())); } catch {} }
  async function install() {
    if (!offer) { setHelp(true); return; }
    try { await offer.prompt(); await offer.userChoice; dismiss(); } catch { setHelp(true); }
    setOffer(null);
  }
  if (!visible) return null;
  const en = document.documentElement.lang === "en";
  return <aside aria-label={en ? "Install CineDay" : "Встановлення КіноДня"} style={{position:"fixed",zIndex:1000,right:16,bottom:"max(16px, env(safe-area-inset-bottom))",width:"min(360px, calc(100vw - 32px))",boxSizing:"border-box",padding:20,borderRadius:18,background:"#edf3f8",color:"#17283b",border:"1px solid #c7d4e2",boxShadow:"0 8px 32px #10243b30"}}>
    <strong>{en ? "Add CineDay to your home screen" : "Додати КіноДень на головний екран"}</strong>
    <p style={{margin:"8px 0 14px",lineHeight:1.45}}>{help ? (en ? "In Safari, tap Share → Add to Home Screen → Add." : "У Safari натисни «Поділитися» → «На початковий екран» → «Додати».") : (en ? "Open the cinema schedule in one tap." : "Відкривай репертуар одним натисканням.")}</p>
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      {!help && <button onClick={() => void install()} style={{border:0,borderRadius:10,padding:"9px 14px",background:"#215b95",color:"white",cursor:"pointer"}}>{offer ? (en ? "Install" : "Встановити") : (en ? "How to add" : "Як додати")}</button>}
      <button onClick={dismiss} style={{border:0,borderRadius:10,padding:"9px 14px",background:"transparent",color:"inherit",cursor:"pointer"}}>{help ? (en ? "Got it" : "Зрозуміло") : (en ? "Later" : "Пізніше")}</button>
    </div>
  </aside>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Root element was not found");
createRoot(root).render(<StrictMode><CineDayApp /><InstallPrompt /></StrictMode>);
