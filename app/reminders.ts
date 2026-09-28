import type { Language } from "./i18n";

type ScheduleReminderItem = { id: string; date: string; start: string; title: string; room: string; location: string };
type DeadlineReminderItem = { id: number; title: string; kind: string; date: string; time?: string; done?: boolean };
type ReminderPreferences = { leaveAlerts: boolean; deadlineAlerts: boolean; tomorrowOverview: boolean };

export type CampusReminder = {
  id: string;
  kind: "leave" | "deadline" | "tomorrow";
  title: string;
  body: string;
  view: "today" | "schedule" | "deadlines";
};

const text = {
  en: {
    leave: "Time to leave",
    leaveBody: (title: string, start: string) => `${title} starts at ${start}. Allow time for your trip to campus.`,
    deadlineSoon: "Deadline in under 2 hours",
    deadlineTomorrow: "Deadline in the next 24 hours",
    deadlineBody: (title: string, time: string) => `${title} is due at ${time}.`,
    tomorrow: "Tomorrow at a glance",
    free: "Tomorrow is class-free.",
    tomorrowBody: (count: number, title: string, start: string) => `${count} ${count === 1 ? "class" : "classes"}. First: ${title} at ${start}.`,
  },
  uk: {
    leave: "Час виходити",
    leaveBody: (title: string, start: string) => `${title} починається о ${start}. Час вирушати до університету.`,
    deadlineSoon: "До дедлайну менше 2 годин",
    deadlineTomorrow: "Дедлайн протягом 24 годин",
    deadlineBody: (title: string, time: string) => `${title} — термін о ${time}.`,
    tomorrow: "Коротко про завтра",
    free: "Завтра занять немає.",
    tomorrowBody: (count: number, title: string, start: string) => `${count} занять. Перше: ${title} о ${start}.`,
  },
  pl: {
    leave: "Czas wyjść",
    leaveBody: (title: string, start: string) => `${title} zaczyna się o ${start}. Czas ruszać na uczelnię.`,
    deadlineSoon: "Mniej niż 2 godziny do terminu",
    deadlineTomorrow: "Termin w ciągu 24 godzin",
    deadlineBody: (title: string, time: string) => `${title} — termin o ${time}.`,
    tomorrow: "Jutrzejszy plan",
    free: "Jutro nie ma zajęć.",
    tomorrowBody: (count: number, title: string, start: string) => `${count} ${count === 1 ? "zajęcia" : "zajęć"}. Pierwsze: ${title} o ${start}.`,
  },
} as const;

function localIso(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function atLocalTime(date: string, time: string) {
  return new Date(`${date}T${time || "23:59"}:00`).getTime();
}

export function collectDueReminders(
  schedule: ScheduleReminderItem[],
  deadlines: DeadlineReminderItem[],
  preferences: ReminderPreferences,
  now = new Date(),
  commuteMinutes = 45,
  language: Language = "en",
) {
  const copy = text[language];
  const reminders: CampusReminder[] = [];
  const nowTime = now.getTime();
  const today = localIso(now);

  if (preferences.leaveAlerts) {
    schedule.filter(item => item.date === today && !/online|teams|platon/i.test(`${item.room} ${item.location}`)).forEach(item => {
      const startsAt = atLocalTime(item.date, item.start);
      const leaveAt = startsAt - commuteMinutes * 60000;
      if (nowTime >= leaveAt && nowTime < startsAt) reminders.push({
        id: `leave:${item.id}:${item.date}`,
        kind: "leave",
        title: copy.leave,
        body: copy.leaveBody(item.title, item.start),
        view: "today",
      });
    });
  }

  if (preferences.deadlineAlerts) {
    deadlines.filter(item => !item.done).forEach(item => {
      const dueAt = atLocalTime(item.date, item.time || "23:59");
      const remaining = dueAt - nowTime;
      if (remaining <= 0 || remaining > 86400000) return;
      const urgent = remaining <= 7200000;
      reminders.push({
        id: `deadline:${item.id}:${urgent ? "2h" : "24h"}`,
        kind: "deadline",
        title: urgent ? copy.deadlineSoon : copy.deadlineTomorrow,
        body: copy.deadlineBody(item.title, item.time || "23:59"),
        view: "deadlines",
      });
    });
  }

  if (preferences.tomorrowOverview && now.getHours() >= 20) {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowItems = schedule.filter(item => item.date === localIso(tomorrow));
    reminders.push({
      id: `tomorrow:${today}`,
      kind: "tomorrow",
      title: copy.tomorrow,
      body: tomorrowItems.length ? copy.tomorrowBody(tomorrowItems.length, tomorrowItems[0].title, tomorrowItems[0].start) : copy.free,
      view: "today",
    });
  }

  return reminders;
}
