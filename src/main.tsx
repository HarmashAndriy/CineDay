import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../app/globals.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Root element was not found");
}

async function start() {
  try {
    const { CineDayApp } = await import("../app/CineDayApp");
    createRoot(root!).render(<StrictMode><CineDayApp /></StrictMode>);
  } catch (error) {
    console.error(error);
    root!.innerHTML = `<main class="startup-error"><h1>The app could not start</h1><p>${error instanceof Error ? error.message : "Unknown startup error"}</p></main>`;
  }
}

start();
