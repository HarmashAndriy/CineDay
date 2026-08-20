import assert from "node:assert/strict";
import test from "node:test";
import { buildQuarterlyAnalyticsXlsx } from "../server/analytics-xlsx.ts";

test("builds an Excel-compatible quarterly analytics report", () => {
  const report = {
    generatedAt: "2026-08-20T12:00:00.000Z",
    year: 2026,
    quarter: 3,
    startDate: "2026-07-01",
    endDate: "2026-07-01",
    summary: {
      visitors: 8,
      pageviews: 14,
      sessions: 9,
      activeSeconds: 420,
      averageSessionSeconds: 47,
      medianSessionSeconds: 38,
      engagedSessionsPercent: 56,
    },
    daily: [{ date: "2026-07-01", visitors: 8, pageviews: 14, sessions: 9, activeSeconds: 420 }],
    breakdowns: {
      pages: [{ key: "/", label: "Сеанси", value: 14 }],
      languages: [{ key: "uk", label: "Українська", value: 14 }],
      cities: [{ key: "warsaw", label: "Варшава", value: 14 }],
      devices: [{ key: "mobile", label: "Телефон", value: 14 }],
      referrers: [{ key: "direct", label: "Прямий перехід", value: 14 }],
      hours: [{ key: "18", label: "18:00", value: 14 }],
    },
  };

  const workbook = buildQuarterlyAnalyticsXlsx(report);
  assert.equal(workbook.readUInt32LE(0), 0x04034b50);
  for (const entry of [
    "[Content_Types].xml",
    "xl/workbook.xml",
    "xl/styles.xml",
    "xl/worksheets/sheet1.xml",
    "xl/worksheets/sheet2.xml",
    "xl/worksheets/sheet3.xml",
  ]) {
    assert.equal(workbook.includes(Buffer.from(entry)), true, `missing ${entry}`);
  }
  assert.equal(workbook.includes(Buffer.from("CineDay · квартальний звіт · Q3 2026")), true);
});
