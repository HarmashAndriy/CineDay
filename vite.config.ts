import { sites } from "@openai/sites-vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import {
  getRepertoire,
  getSchedule,
  InvalidScheduleCityError,
  InvalidScheduleDateError,
  InvalidScheduleLanguageError,
  parseAudienceLanguage,
  parseCity,
  parseRequestedDates,
} from "./server/schedule-service";

function absoluteSocialUrls(): Plugin {
  return {
    name: "kinoden-social-urls",
    transformIndexHtml(html) {
      const siteUrl = (process.env.URL ?? process.env.DEPLOY_PRIME_URL ?? "http://localhost:4173").replace(/\/$/, "");
      return html.replaceAll("%SITE_URL%", siteUrl);
    },
  };
}

function liveScheduleApi(): Plugin {
  return {
    name: "kinoden-live-schedule-api",
    configureServer(server) {
      server.middlewares.use("/api/repertoire", async (request, response) => {
        try {
          const url = new URL(request.url ?? "/", "http://localhost");
          const language = parseAudienceLanguage(url.searchParams.get("language"));
          const city = parseCity(url.searchParams.get("city"));
          const repertoire = await getRepertoire(language, city);
          response.statusCode = 200;
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.setHeader("Cache-Control", "no-store");
          response.end(JSON.stringify(repertoire));
        } catch (error) {
          const isInvalidRequest = error instanceof InvalidScheduleLanguageError
            || error instanceof InvalidScheduleCityError;
          response.statusCode = isInvalidRequest ? 400 : 502;
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.end(JSON.stringify({
            error: isInvalidRequest ? error.message : "Не вдалося оновити весь репертуар. Спробуйте ще раз.",
          }));
        }
      });

      server.middlewares.use("/api/schedule", async (request, response) => {
        try {
          const url = new URL(request.url ?? "/", "http://localhost");
          const dates = parseRequestedDates(url.searchParams.get("dates"));
          const language = parseAudienceLanguage(url.searchParams.get("language"));
          const city = parseCity(url.searchParams.get("city"));
          const schedule = await getSchedule(dates, language, city);
          response.statusCode = 200;
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.setHeader("Cache-Control", "no-store");
          response.end(JSON.stringify(schedule));
        } catch (error) {
          const isInvalidRequest = error instanceof InvalidScheduleDateError
            || error instanceof InvalidScheduleLanguageError
            || error instanceof InvalidScheduleCityError;
          response.statusCode = isInvalidRequest ? 400 : 502;
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.end(JSON.stringify({
            error: isInvalidRequest ? error.message : "Не вдалося оновити живий розклад. Спробуйте ще раз.",
          }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), absoluteSocialUrls(), liveScheduleApi(), sites()],
});
