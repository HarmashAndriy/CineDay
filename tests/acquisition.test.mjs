import assert from "node:assert/strict";
import test from "node:test";
import { campaignSource, taggedUrl } from "../app/acquisition.ts";

test("accepts bounded campaign labels only", () => {
  assert.equal(campaignSource("?utm_source=Telegram"), "campaign-telegram");
  assert.equal(campaignSource("?utm_source=bad%20value"), null);
  assert.equal(campaignSource("?utm_source=" + "a".repeat(41)), null);
  assert.equal(campaignSource(""), null);
});
test("preserves film paths when tagging shared URLs", () => {
  const url = new URL(taggedUrl("/uk/warsaw/film/test--movie-abc", "https://example.org", "share"));
  assert.equal(url.pathname, "/uk/warsaw/film/test--movie-abc");
  assert.equal(url.searchParams.get("utm_source"), "share");
});
