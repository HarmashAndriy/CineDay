export const SEMESTER_WEEKS = 13;

const DAY_MS = 86_400_000;

export type SemesterProgress =
  | { state: "upcoming"; daysUntil: number; week: null; percent: 0; totalWeeks: number }
  | { state: "active"; daysUntil: 0; week: number; percent: number; totalWeeks: number }
  | { state: "complete"; daysUntil: 0; week: number; percent: 100; totalWeeks: number };

function localDayTimestamp(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

export function getSemesterProgress(now = new Date(), totalWeeks = SEMESTER_WEEKS): SemesterProgress {
  // September belongs to the academic year that starts on the upcoming 1 October.
  const startYear = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  const start = Date.UTC(startYear, 9, 1);
  const elapsedDays = Math.floor((localDayTimestamp(now) - start) / DAY_MS);
  const totalDays = totalWeeks * 7;

  if (elapsedDays < 0) return { state:"upcoming", daysUntil:-elapsedDays, week:null, percent:0, totalWeeks };
  if (elapsedDays >= totalDays) return { state:"complete", daysUntil:0, week:totalWeeks, percent:100, totalWeeks };

  return {
    state:"active",
    daysUntil:0,
    week:Math.floor(elapsedDays / 7) + 1,
    percent:Math.round((elapsedDays / totalDays) * 100),
    totalWeeks,
  };
}
