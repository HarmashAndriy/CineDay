import assert from "node:assert/strict";
import test from "node:test";
import { getSemesterProgress } from "../app/semester-progress.ts";

test("counts down to the 1 October semester start", () => {
  assert.deepEqual(getSemesterProgress(new Date(2026, 8, 29)), {
    state:"upcoming", daysUntil:2, week:null, percent:0, totalWeeks:13,
  });
});

test("starts week one on 1 October", () => {
  assert.deepEqual(getSemesterProgress(new Date(2026, 9, 1)), {
    state:"active", daysUntil:0, week:1, percent:0, totalWeeks:13,
  });
});

test("moves to week two after seven days", () => {
  assert.equal(getSemesterProgress(new Date(2026, 9, 8)).week, 2);
});

test("marks the semester complete after thirteen weeks", () => {
  assert.deepEqual(getSemesterProgress(new Date(2026, 11, 31)), {
    state:"complete", daysUntil:0, week:13, percent:100, totalWeeks:13,
  });
});
