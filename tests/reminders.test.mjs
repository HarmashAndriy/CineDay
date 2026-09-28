import assert from "node:assert/strict";
import test from "node:test";
import { collectDueReminders } from "../app/reminders.ts";

const enabled = { leaveAlerts: true, deadlineAlerts: true, tomorrowOverview: true };

test("creates a leave reminder inside the commute window", () => {
  const reminders = collectDueReminders(
    [{ id: "class-1", date: "2026-09-28", start: "10:00", title: "Management", room: "A5", location: "Campus" }],
    [], enabled, new Date("2026-09-28T09:20:00"), 45,
  );
  assert.equal(reminders[0].kind, "leave");
});

test("uses only the urgent deadline window when under two hours remain", () => {
  const reminders = collectDueReminders([], [{ id: 1, title: "Essay", kind: "Assignment", date: "2026-09-28", time: "11:00" }], enabled, new Date("2026-09-28T09:30:00"));
  assert.deepEqual(reminders.map(item => item.id), ["deadline:1:2h"]);
});

test("creates one evening overview including a class-free day", () => {
  const reminders = collectDueReminders([], [], enabled, new Date("2026-09-28T20:05:00"));
  assert.equal(reminders[0].body, "Tomorrow is class-free.");
});

test("respects disabled reminder preferences", () => {
  const reminders = collectDueReminders([{ id: "class-1", date: "2026-09-28", start: "10:00", title: "Management", room: "A5", location: "Campus" }], [], { leaveAlerts: false, deadlineAlerts: false, tomorrowOverview: false }, new Date("2026-09-28T09:20:00"));
  assert.equal(reminders.length, 0);
});
