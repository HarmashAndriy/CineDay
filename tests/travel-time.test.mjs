import assert from "node:assert/strict";
import test from "node:test";
import { assessHomeBreak } from "../app/travel-time.ts";

test("recommends home when the two trips still leave a full hour there", () => {
  assert.deepEqual(assessHomeBreak(180, 40, 40), {
    roundTripMinutes: 80,
    homeMinutes: 100,
    worthGoingHome: true,
  });
});

test("does not recommend home when less than an hour would remain", () => {
  assert.deepEqual(assessHomeBreak(150, 50, 45), {
    roundTripMinutes: 95,
    homeMinutes: 55,
    worthGoingHome: false,
  });
});

test("exactly one hour at home qualifies", () => {
  assert.equal(assessHomeBreak(140, 40, 40).worthGoingHome, true);
});
