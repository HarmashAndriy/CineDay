import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

test("builds a Netlify-ready Campus PWA", async () => {
  const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");

  assert.match(html, /<html[^>]*lang="en"/i);
  assert.match(html, /<title>Campus/);
  assert.match(html, /rel="icon"[^>]*href="\/favicon.svg"/);
  assert.match(html, /rel="manifest"[^>]*href="\/manifest.webmanifest"/);
  assert.match(html, /name="theme-color" content="#f4f5f9"/);
  assert.doesNotMatch(html, /%SITE_URL%|codex-preview|Your site is taking shape/);

  await access(new URL("../dist/icon-192.png", import.meta.url));
  await access(new URL("../dist/icon-512.png", import.meta.url));
  await access(new URL("../dist/manifest.webmanifest", import.meta.url));
  await access(new URL("../dist/service-worker.js", import.meta.url));
  await access(new URL("../dist/robots.txt", import.meta.url));
});
