import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

test("builds a Netlify-ready Kinoden homepage", async () => {
  const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");

  assert.match(html, /<html[^>]*lang="uk"/i);
  assert.match(html, /<title>Кінодень/);
  assert.match(html, /rel="icon"[^>]*href="\/favicon.png"/);
  assert.match(html, /kinoden:theme:v1/);
  assert.match(html, /rel="canonical" href="http:\/\/localhost:4173\/"/);
  assert.match(html, /property="og:image" content="http:\/\/localhost:4173\/og-pastel.png"/);
  assert.match(html, /name="twitter:image" content="http:\/\/localhost:4173\/og-pastel.png"/);
  assert.doesNotMatch(html, /%SITE_URL%|codex-preview|Your site is taking shape/);

  await access(new URL("../dist/og-pastel.png", import.meta.url));
  await access(new URL("../dist/favicon.png", import.meta.url));
  await access(new URL("../dist/apple-touch-icon.png", import.meta.url));
  await access(new URL("../dist/robots.txt", import.meta.url));
  await access(new URL("../dist/.openai/hosting.json", import.meta.url));
});
