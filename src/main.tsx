import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "react-loading-skeleton/dist/skeleton.css";
import "../app/globals.css";
import "../app/editorial.css";
import { CineDayApp } from "../app/CineDayApp";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Root element was not found");
}

createRoot(root).render(
  <StrictMode>
    <CineDayApp />
  </StrictMode>,
);
