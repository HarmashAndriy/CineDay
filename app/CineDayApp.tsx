"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { AuthScreen } from "./AuthScreen";
import { supabase } from "./supabase";
import { Language, LanguageProvider, useI18n } from "./i18n";
import { CampusReminder, collectDueReminders } from "./reminders";
import { AdminPage } from "./AdminPage";
import { assessHomeBreak, fetchTravelTimes } from "./travel-time";
import { getSemesterProgress } from "./semester-progress";

type View = "today" | "schedule" | "deadlines" | "more";
type AddMode = "choose" | "deadline" | "class" | "exam" | "pickup" | null;
type Task = { id: number; title: string; course: string; due: string; tone: "red" | "amber" | "blue"; done: boolean; sortAt?: number };
type AddedItem = { id: number; title: string; kind: string; date: string; time?: string; done?: boolean };
type ScheduleItem = { id: string; date: string; start: string; end: string; title: string; type: string; room: string; location: string; university?: string; professor?: string; topic?: string; source?: "imported" | "manual" };
type SettingsPanel = "profile" | "locations" | "transport" | "notifications" | "class" | "route" | "project" | null;
type Preferences = { name: string; programme: string; home: string; university: string; universityLocation: string; homeLat?: number; homeLon?: number; typicalTripMinutes: number; passStart: string; passDays: string; passPrice: string; leaveAlerts: boolean; deadlineAlerts: boolean; tomorrowOverview: boolean; onboardingComplete?: boolean; language?: Language };
type WeatherInfo = { temperature: number; code: number; precipitation: number; location: string };
type DeviceNotificationState = NotificationPermission | "unsupported";

const initialTasks: Task[] = [];
const sampleTaskTitles = new Set(["Submit risk register", "Read chapters 4–5", "Prepare research outline"]);
const sampleAddedTitles = new Set(["Review seminar notes"]);
const COMMUTE_MINUTES = 45;
const MINIMUM_USEFUL_HOME_TIME = 60;

function localIso(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function timeInMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatMinutes(value: number) {
  if (value <= 0) return "Back-to-back";
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return `${hours ? `${hours}h ` : ""}${minutes ? `${minutes}m` : ""}`.trim();
}

function scheduleTime(date: string, time: string) {
  return new Date(`${date}T${time}:00`).toISOString();
}

function formatDeadline(date: string, time?: string) {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T12:00:00`) : null;
  const day = parsed ? parsed.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : date;
  return time ? `${day} · ${time}` : day;
}

function deadlineMeta(date: string, time = "23:59") {
  const due = new Date(`${date}T${time}:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const days = Math.round((dueDay.getTime() - today.getTime()) / 86400000);
  const exact = formatDeadline(date, time);
  if (due.getTime() < now.getTime()) return { label: "Overdue", detail: exact, tone: "red" as const, sortAt: due.getTime() };
  if (days === 0) return { label: "Due today", detail: time, tone: "red" as const, sortAt: due.getTime() };
  if (days === 1) return { label: "Tomorrow", detail: time, tone: "amber" as const, sortAt: due.getTime() };
  return { label: `${days} days left`, detail: exact, tone: days <= 3 ? "amber" as const : "blue" as const, sortAt: due.getTime() };
}

type GapTravel = { toHome?: number; toUniversity?: number; toHomeSource?: "transitous" | "estimate"; toUniversitySource?: "transitous" | "estimate"; loading?: boolean; error?: boolean };

function isOnlineClass(item: ScheduleItem) {
  return /online|teams|platon/i.test(`${item.room} ${item.location}`);
}

function BreakAdvice({ previous, next, travel }: { previous: ScheduleItem; next: ScheduleItem; travel?: GapTravel }) {
  const gap = Math.max(0, timeInMinutes(next.start) - timeInMinutes(previous.end));
  const previousOnline = isOnlineClass(previous);
  const nextOnline = isOnlineClass(next);
  if (previousOnline && nextOnline) return <div className="schedule-gap worth-home"><div><strong>{formatMinutes(gap)} break</strong><span>No commute needed</span></div><div><b>Stay at home</b><small>Your next class is online too</small></div></div>;
  if (!previousOnline && !nextOnline && gap < MINIMUM_USEFUL_HOME_TIME) return <div className="schedule-gap stay-campus"><div><strong>{formatMinutes(gap)} break</strong><span>Too short for an hour at home</span></div><div><b>Not worth going home</b><small>Even before travel time is added</small></div></div>;
  if (travel?.loading) return <div className="schedule-gap calculating-route"><div><strong>{formatMinutes(gap)} break</strong><span>Calculating live transit…</span></div></div>;
  if (!travel || travel.error || (!travel.toHome && !previousOnline) || (!travel.toUniversity && !nextOnline)) return <div className="schedule-gap stay-campus"><div><strong>{formatMinutes(gap)} break</strong><span>Live route unavailable</span></div><div><b>Check the route first</b><small>No recommendation without travel times</small></div></div>;
  const sourceLabel = (source?: "transitous" | "estimate") => source === "estimate" ? "saved estimate" : "Transitous";
  if (previousOnline) { const duration = travel.toUniversity!; const leaveAt = timeInMinutes(next.start)-duration; return <div className="schedule-gap worth-home"><div><strong>{formatMinutes(gap)} break</strong><span>You are already at home</span></div><div><b>Leave at {String(Math.floor(leaveAt/60)).padStart(2,"0")}:{String((leaveAt+1440)%60).padStart(2,"0")}</b><small>{formatMinutes(duration)} · {sourceLabel(travel.toUniversitySource)}</small></div></div>; }
  if (nextOnline) return <div className="schedule-gap worth-home"><div><strong>{formatMinutes(gap)} break</strong><span>{formatMinutes(travel.toHome!)} to home</span></div><div><b>Go home for your online class</b><small>About {formatMinutes(Math.max(0,gap-travel.toHome!))} at home · {sourceLabel(travel.toHomeSource)}</small></div></div>;
  const assessment = assessHomeBreak(gap, travel.toHome!, travel.toUniversity!, MINIMUM_USEFUL_HOME_TIME);
  return <div className={`schedule-gap ${assessment.worthGoingHome ? "worth-home" : "stay-campus"}`}><div><strong>{formatMinutes(gap)} break</strong><span>{formatMinutes(travel.toHome!)} home + {formatMinutes(travel.toUniversity!)} back</span></div><div><b>{assessment.worthGoingHome ? "Worth going home" : "Not worth going home"}</b><small>{assessment.homeMinutes ? `${formatMinutes(assessment.homeMinutes)} at home` : "Stay near campus"} · {sourceLabel(travel.toHomeSource)} / {sourceLabel(travel.toUniversitySource)}</small></div></div>;
}

function parseIcsDate(value: string) {
  const clean = value.replace(/[^0-9TZ]/g, "");
  return { date: `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`, time: clean.length >= 13 ? `${clean.slice(9, 11)}:${clean.slice(11, 13)}` : "00:00" };
}

function cleanIcsText(value = "") {
  return value.replace(/\\n/g, " · ").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\").trim();
}

function universityFromUrl(value: string) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    if (host.includes("vistula.edu.pl")) return "Vistula University";
    const usosMatch = host.match(/(?:usosapps|usosweb)\.([^.]+)\./);
    if (usosMatch) return usosMatch[1].replace(/[-_]/g, " ").replace(/\b\w/g, letter => letter.toUpperCase());
  } catch { /* A downloaded file has no source URL. */ }
  return "";
}

function parseIcsCalendar(source: string): ScheduleItem[] {
  const unfolded = source.replace(/\r?\n[ \t]/g, "");
  return unfolded.split("BEGIN:VEVENT").slice(1).map((block, index) => {
    const read = (key: string) => cleanIcsText(block.match(new RegExp(`^${key}(?:;[^:]*)?:(.*)$`, "m"))?.[1]);
    const start = parseIcsDate(read("DTSTART"));
    const end = parseIcsDate(read("DTEND"));
    const rawSummary = read("SUMMARY");
    const [prefix, ...nameParts] = rawSummary.split(" - ");
    const title = (nameParts.length ? nameParts.join(" - ") : prefix).split("; SPEC.:")[0].trim();
    const description = read("DESCRIPTION");
    const room = description.match(/(?:Room|Classroom|Sala):\s*([^·]+)/i)?.[1]?.trim() || "Room TBA";
    const university = description.split("·").map(part => part.trim()).find(part => /university|academy|college|polytechnic|school/i.test(part) && !/^https?:/i.test(part));
    return { id: `${start.date}-${start.time}-${index}`, date: start.date, start: start.time, end: end.time, title, type: nameParts.length ? prefix : "Class", room, location: read("LOCATION"), university };
  }).filter(item => item.date && item.title).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
}

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
    flag: <><path d="M5 21V4"/><path d="M5 5h10l-1.5 3L15 11H5"/></>,
    grid: <><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    rain: <><path d="M7 17h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.2 8.1 4.5 4.5 0 0 0 7 17Z"/><path d="m8 20-1 2M13 20l-1 2M18 20l-1 2"/></>,
    walk: <><circle cx="13" cy="4" r="2"/><path d="m10 22 2-7-3-3 2-5 4 3 3 1M6 22l3-7M14 15l4 7"/></>,
    pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    bag: <><path d="M6 8h12l1 13H5L6 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></>,
    bottle: <><path d="M9 3h6M10 3v4l-2 3v10a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V10l-2-3V3"/><path d="M8 13h8"/></>,
    chevron: <path d="m9 18 6-6-6-6"/>,
    check: <path d="m5 12 4 4L19 6"/>,
    home: <><path d="m3 11 9-8 9 8"/><path d="M5 10v11h14V10M9 21v-7h6v7"/></>,
    bus: <><rect x="5" y="3" width="14" height="17" rx="3"/><path d="M5 9h14M8 20v2M16 20v2"/><circle cx="9" cy="15" r="1"/><circle cx="15" cy="15" r="1"/></>,
    moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21h-4v-.1A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3v-4h.1A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.1A1.7 1.7 0 0 0 15.4 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.14.37.36.7.66.96.3.27.69.41 1.1.41H21v4h-.1a1.7 1.7 0 0 0-1.5.63Z"/></>,
    book: <><path d="M4 4h6a3 3 0 0 1 3 3v14a3 3 0 0 0-3-3H4V4Z"/><path d="M20 4h-4a3 3 0 0 0-3 3v14a3 3 0 0 1 3-3h4V4Z"/></>,
  };
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: string; label: string; onClick: () => void }) {
  return <button className={`nav-button ${active ? "active" : ""}`} onClick={onClick} aria-current={active ? "page" : undefined}><Icon name={icon}/><span>{label}</span></button>;
}

function weatherDescription(code: number, precipitation: number) {
  if (precipitation > 0 || (code >= 51 && code <= 82)) return "Rain nearby";
  if (code >= 95) return "Thunderstorms";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 1 && code <= 3) return "Partly cloudy";
  if (code === 0) return "Clear sky";
  return "Current conditions";
}

async function showDeviceNotification(reminder: Pick<CampusReminder, "id" | "title" | "body" | "view">) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const options: NotificationOptions = { body: reminder.body, icon: "/icon-192.png", badge: "/icon-192.png", tag: reminder.id, data: { url: `/?view=${reminder.view}` } };
  try {
    const registration = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (registration) await registration.showNotification(reminder.title, options);
    else new Notification(reminder.title, options);
  } catch (error) {
    console.warn("Device notification could not be displayed.", error);
  }
}

function TodayView({ tasks, toggleTask, checklist, toggleChecklist, goSchedule, goDeadlines, openPanel, schedule, preferences, weather, commuteMinutes, commuteSource, commuteLoading }: { tasks: Task[]; toggleTask: (id: number) => void; checklist: Record<string, boolean>; toggleChecklist: (key: string) => void; goSchedule: () => void; goDeadlines: () => void; openPanel: (panel: SettingsPanel) => void; schedule: ScheduleItem[]; preferences: Preferences; weather: WeatherInfo | null; commuteMinutes: number | null; commuteSource: "transitous" | "estimate" | null; commuteLoading: boolean }) {
  const { language, t } = useI18n();
  const locale = language === "uk" ? "uk-UA" : language === "pl" ? "pl-PL" : "en-GB";
  const now = new Date();
  const todayIso = now.toLocaleDateString("sv-SE");
  const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowIso = tomorrow.toLocaleDateString("sv-SE");
  const todayItems = schedule.filter(item => item.date === todayIso);
  const tomorrowItems = schedule.filter(item => item.date === tomorrowIso);
  const nextClass = schedule.find(item => item.date >= todayIso);
  const firstClass = todayItems[0];
  const firstName = preferences.name.split(" ")[0];
  const longDate = now.toLocaleDateString(locale, {weekday:"long", day:"numeric", month:"long"});
  const classDuration = firstClass ? (() => { const [sh, sm] = firstClass.start.split(":").map(Number); const [eh, em] = firstClass.end.split(":").map(Number); return (eh * 60 + em) - (sh * 60 + sm); })() : 0;
  const leaveAt = firstClass && commuteMinutes != null ? (() => { const total = timeInMinutes(firstClass.start) - commuteMinutes; return `${String(Math.floor((total + 1440) / 60) % 24).padStart(2,"0")}:${String((total + 1440) % 60).padStart(2,"0")}`; })() : "—";
  const nextDate = nextClass ? new Date(`${nextClass.date}T12:00:00`).toLocaleDateString(locale, {weekday:"long", day:"numeric", month:"short"}) : "";
  return <>
    <section className="day-heading">
      <div><p className="eyebrow">{longDate}</p><h1>{language === "uk" ? `Доброго ранку, ${firstName}.` : language === "pl" ? `Dzień dobry, ${firstName}.` : `Good morning, ${firstName}.`}</h1><p className="heading-copy">{todayItems.length ? (language === "uk" ? `${todayItems.length} заняття сьогодні. Перше починається о ${todayItems[0].start}.` : language === "pl" ? `${todayItems.length} zajęcia dzisiaj. Pierwsze zaczynają się o ${todayItems[0].start}.` : `${todayItems.length} ${todayItems.length === 1 ? "class" : "classes"} today. Your first one starts at ${todayItems[0].start}.`) : schedule.length ? t("Today is class-free. Your time is yours.") : t("Import your timetable to plan the day around your classes.")}</p></div>
      <div className="weather-pill"><Icon name={weather && weather.code === 0 ? "sun" : "rain"}/><div><strong>{weather ? `${Math.round(weather.temperature)}°` : "—°"}</strong><span>{weather ? `${weather.location} · ${t(weatherDescription(weather.code, weather.precipitation))}` : t("Updating local weather…")}</span></div></div>
    </section>
    {firstClass ? <section className="focus-card">
      <div className="focus-accent" /><div className="focus-topline"><span className="status-label">NEXT CLASS TODAY</span><span className="live-dot">Starts at {firstClass.start}</span></div>
      <div className="focus-content"><div className="course-time"><span>{firstClass.start}</span><i>{classDuration} min</i></div><div className="course-main"><h2>{firstClass.title}</h2><p>{firstClass.type} · {firstClass.university || preferences.university}</p><div className="course-place"><span><Icon name="pin" size={17}/> {firstClass.room}</span><button onClick={goSchedule}>View schedule <Icon name="chevron" size={15}/></button></div></div>{!firstClass.room.toLowerCase().includes("online") && <div className="leave-panel"><p>LEAVE HOME AT</p><strong>{leaveAt}</strong><span><Icon name="walk" size={16}/> {commuteLoading ? "Checking the timetable…" : commuteMinutes != null ? `${formatMinutes(commuteMinutes)} · ${commuteSource === "estimate" ? "your estimate" : "Transitous"}` : "Trip time unavailable"}</span><button onClick={() => openPanel("route")}><Icon name="bus" size={17}/> View route</button></div>}</div>
      <div className="prep-row"><span><Icon name={weather && weather.code === 0 ? "sun" : "rain"} size={18}/> {weather ? t(weatherDescription(weather.code, weather.precipitation)) : t("Weather updating")}</span><span><Icon name="bag" size={18}/> Check class materials</span><span><Icon name="bottle" size={18}/> Fill your bottle</span></div>
    </section> : <section className="focus-card free-today-card"><div className="focus-accent"/><div className="free-today-icon"><Icon name="sun" size={27}/></div><div><p className="status-label">{t("Class-free day").toUpperCase()}</p><h2>{t("No classes today")}</h2><p>{nextClass ? (language === "uk" ? `Далі: ${nextClass.title} · ${nextDate} о ${nextClass.start}` : language === "pl" ? `Następne: ${nextClass.title} · ${nextDate} o ${nextClass.start}` : `Next: ${nextClass.title} · ${nextDate} at ${nextClass.start}`) : t("No university classes are scheduled.")}</p></div><button onClick={goSchedule}>{t("View timetable")} <Icon name="chevron" size={15}/></button></section>}
    <div className="today-grid">
      <section className="panel timeline-panel"><div className="panel-heading"><div><p className="section-label">{t("Today's plan").toUpperCase()}</p><h3>{t(todayItems.length ? "Your classes at a glance" : "A clear day")}</h3></div><button className="text-button" onClick={goSchedule}>{t("Full schedule")} <Icon name="chevron" size={15}/></button></div><div className="timeline">{todayItems.length ? todayItems.map((item, index) => <div className={`timeline-item ${index === 0 ? "active" : ""}`} key={item.id}><time>{item.start}</time><div className="rail"><i/></div><div><strong>{item.title}</strong><span>{item.room} · {item.end}</span></div></div>) : <div className="empty-today-plan"><span><Icon name="sun"/></span><div><strong>{t("No university commitments")}</strong><p>{t("Nothing is scheduled for this day. The day is yours.")}</p></div></div>}</div></section>
      <section className="panel tasks-panel"><div className="panel-heading"><div><p className="section-label">{t("Upcoming").toUpperCase()}</p><h3>{t("Deadlines")}</h3></div><span className="count-badge">{tasks.filter(item => !item.done).length}</span></div><div className="task-list">{tasks.length ? tasks.map(task => <button key={task.id} className={`task-row ${task.done ? "done" : ""}`} onClick={() => toggleTask(task.id)}><span className={`check-circle ${task.done ? "checked" : ""}`}>{task.done && <Icon name="check" size={13}/>}</span><span className="task-copy"><strong>{task.title}</strong><small>{t(task.course)}</small></span><span className={`due ${task.tone}`}>{task.due}</span></button>) : <div className="deadline-empty-compact"><Icon name="flag" size={20}/><span><strong>{t("No deadlines yet")}</strong><small>{t("Add one when you have something due.")}</small></span></div>}</div><button className="panel-action" onClick={goDeadlines}>{t(tasks.length ? "View all deadlines" : "Add your first deadline")} <Icon name="chevron" size={15}/></button></section>
      <section className="panel prep-panel">{todayItems.length ? <><div className="panel-heading"><div><p className="section-label">{t("Before you leave").toUpperCase()}</p><h3>{t("Ready for campus?")}</h3></div><span className="progress-copy">{Object.values(checklist).filter(Boolean).length}/4</span></div><div className="progress-track"><i style={{width: `${Object.values(checklist).filter(Boolean).length * 25}%`}}/></div><div className="check-grid">{[["laptop","Laptop + charger"],["assignment","Printed assignment"],["umbrella","Umbrella"],["bottle","Water bottle"]].map(([key,label]) => <button key={key} className={checklist[key] ? "checked" : ""} onClick={() => toggleChecklist(key)}><span>{checklist[key] && <Icon name="check" size={13}/>}</span>{label}</button>)}</div></> : <div className="free-prep"><span><Icon name="home"/></span><div><p className="section-label">{t("No campus prep").toUpperCase()}</p><h3>{t("Nothing to pack today")}</h3><small>{t("Your checklist will return on your next class day.")}</small></div></div>}</section>
      <section className="panel evening-panel"><div className="moon-icon"><Icon name="moon"/></div><div><p className="section-label">{t("Tomorrow").toUpperCase()}</p><h3>{tomorrowItems.length ? `${tomorrowItems.length} ${t(tomorrowItems.length === 1 ? "class" : "classes")} · ${tomorrowItems[0].start}` : t("Tomorrow is class-free")}</h3><p>{tomorrowItems.length ? `${tomorrowItems[0].title} · ${tomorrowItems[0].room}` : t("No university classes are scheduled.")}</p></div><button aria-label="View tomorrow" onClick={goSchedule}><Icon name="chevron"/></button></section>
    </div>
  </>;
}

function ScheduleView({ schedule, openImport, preferences, openItem }: { schedule: ScheduleItem[]; openImport: () => void; preferences: Preferences; openItem: (item: ScheduleItem) => void }) {
  const { language, t } = useI18n();
  const locale = language === "uk" ? "uk-UA" : language === "pl" ? "pl-PL" : "en-GB";
  const [weekOffset, setWeekOffset] = useState(0);
  const [selected, setSelected] = useState(() => (new Date().getDay() + 6) % 7);
  const [showWeekends, setShowWeekends] = useState(true);
  const [gapTravel, setGapTravel] = useState<Record<string, GapTravel>>({});
  const monday = new Date();
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + weekOffset * 7);
  const allWeekDays = Array.from({length: 7}, (_, index) => {
    const value = new Date(monday);
    value.setDate(monday.getDate() + index);
    return {day:value.toLocaleDateString(locale, {weekday:"short"}), date:value.toLocaleDateString(locale, {day:"2-digit"}), iso:localIso(value)};
  });
  const weekDays = showWeekends ? allWeekDays : allWeekDays.slice(0, 5);
  const weekEnd = new Date(monday);
  weekEnd.setDate(monday.getDate() + (showWeekends ? 6 : 4));
  const weekLabel = `${monday.toLocaleDateString(locale, {day:"numeric", month:"long"})} – ${weekEnd.toLocaleDateString(locale, {day:"numeric", month:"long", year:"numeric"})}`;
  const dayItems = schedule.filter(item => item.date === weekDays[selected].iso);
  const daySignature = dayItems.map(item => `${item.id}:${item.date}:${item.start}:${item.end}:${item.room}:${item.location}`).join("|");
  const minutes = dayItems.reduce((total, item) => total + timeInMinutes(item.end) - timeInMinutes(item.start), 0);
  const breakMinutes = dayItems.slice(1).reduce((total, item, index) => total + Math.max(0, timeInMinutes(item.start) - timeInMinutes(dayItems[index].end)), 0);
  const classCount = `${dayItems.length} ${t(dayItems.length === 1 ? "class" : "classes")}`;
  useEffect(() => {
    const controller = new AbortController();
    const gapKeys = dayItems.slice(1).map((item, index) => `${dayItems[index].id}:${item.id}`);
    if (!gapKeys.length) { setGapTravel({}); return () => controller.abort(); }
    const legs = dayItems.slice(1).flatMap((item, index) => {
      const previous = dayItems[index];
      const key = gapKeys[index];
      const gap = Math.max(0,timeInMinutes(item.start)-timeInMinutes(previous.end));
      if (!isOnlineClass(previous) && !isOnlineClass(item) && gap < MINIMUM_USEFUL_HOME_TIME) return [];
      return [
        ...(!isOnlineClass(previous) ? [{id:`${key}:home`, origin:preferences.universityLocation, destination:preferences.home, departureTime:scheduleTime(previous.date, previous.end)}] : []),
        ...(!isOnlineClass(item) ? [{id:`${key}:university`, origin:preferences.home, destination:preferences.universityLocation, arrivalTime:scheduleTime(item.date, item.start)}] : []),
      ];
    });
    if (!legs.length) { setGapTravel({}); return () => controller.abort(); }
    if (!preferences.home.trim() || !preferences.universityLocation.trim()) {
      setGapTravel(Object.fromEntries(gapKeys.map(key => [key, {error:true}])));
      return () => controller.abort();
    }
    const homeOrigin = preferences.homeLat != null && preferences.homeLon != null ? `${preferences.homeLat},${preferences.homeLon}` : preferences.home;
    legs.forEach(leg => {
      if (leg.origin === preferences.home) leg.origin = homeOrigin;
      if (leg.destination === preferences.home) leg.destination = homeOrigin;
    });
    setGapTravel(Object.fromEntries(gapKeys.map(key => [key, {loading:true}])));
    fetchTravelTimes(legs, preferences.typicalTripMinutes, controller.signal).then(results => {
      const byId = new Map(results.map(result => [result.id, result]));
      setGapTravel(Object.fromEntries(gapKeys.map(key => {
        const home = byId.get(`${key}:home`);
        const university = byId.get(`${key}:university`);
        const previous = dayItems[gapKeys.indexOf(key)];
        const next = dayItems[gapKeys.indexOf(key) + 1];
        const needsHome = !isOnlineClass(previous);
        const needsUniversity = !isOnlineClass(next);
        return [key, {toHome:home?.minutes, toUniversity:university?.minutes, toHomeSource:home?.source, toUniversitySource:university?.source, error:(needsHome && !home?.minutes) || (needsUniversity && !university?.minutes)}];
      })));
    }).catch(error => { if (error.name !== "AbortError") setGapTravel(Object.fromEntries(gapKeys.map(key => [key, {error:true}]))); });
    return () => controller.abort();
  }, [daySignature, preferences.home, preferences.homeLat, preferences.homeLon, preferences.universityLocation, preferences.typicalTripMinutes]);
  const liveRoundTrips = Object.values(gapTravel).filter(item => item.toHome && item.toUniversity).map(item => item.toHome! + item.toUniversity!);
  function moveWeek(amount: number) { setWeekOffset(current => current + amount); setSelected(0); }
  return <section className="page-view">
    <div className="page-heading schedule-heading"><div><p className="eyebrow">{t("Timetable").toUpperCase()}</p><h1>{t("Your schedule")}</h1><p>{weekLabel}</p></div><button className="import-button" onClick={openImport}><Icon name="calendar" size={17}/> {t("Import USOS / ICS")}</button></div>
    <div className="week-navigator"><button aria-label="Previous week" onClick={() => moveWeek(-1)}><Icon name="chevron" size={18}/></button><button className="week-current" onClick={() => { setWeekOffset(0); setSelected(Math.min((new Date().getDay() + 6) % 7, showWeekends ? 6 : 4)); }}>{weekOffset === 0 ? t("This week") : weekLabel}</button><button className={`weekend-toggle ${showWeekends ? "on" : ""}`} aria-pressed={showWeekends} onClick={() => setShowWeekends(current => { if (current && selected > 4) setSelected(4); return !current; })}>{t("Weekend")}</button><button aria-label="Next week" onClick={() => moveWeek(1)}><Icon name="chevron" size={18}/></button></div>
    <div className={`week-switch ${showWeekends ? "seven-days" : "five-days"}`}>{weekDays.map((item, index) => { const count = schedule.filter(entry => entry.date === item.iso).length; return <button key={item.iso} className={selected === index ? "active" : ""} onClick={() => setSelected(index)}><span>{item.day}</span><strong>{item.date}</strong><i>{count}</i></button>; })}</div>
    <div className="schedule-layout"><div className="day-column">{dayItems.length ? dayItems.map((item, index) => { const gapKey = index > 0 ? `${dayItems[index - 1].id}:${item.id}` : ""; return <div key={item.id}>{index > 0 && <BreakAdvice previous={dayItems[index - 1]} next={item} travel={gapTravel[gapKey]}/>}<div className="schedule-event"><time>{item.start}</time><button className={`event-card ${index % 2 ? "mint" : "violet"}`} onClick={() => openItem(item)}><span>{item.start}–{item.end} · {item.type}</span><h3>{item.title}</h3><p>{item.room} · {item.location || preferences.universityLocation}</p>{(item.professor || item.topic) && <small className="event-meta">{[item.professor, item.topic].filter(Boolean).join(" · ")}</small>}</button></div></div>; }) : schedule.length ? <div className="schedule-empty class-free"><span><Icon name="sun" size={26}/></span><h3>{t("Class-free day")}</h3><p>{t("Nothing is scheduled for this day. The day is yours.")}</p></div> : <div className="schedule-empty"><span><Icon name="calendar" size={26}/></span><h3>{t("No timetable imported")}</h3><p>{t("Import your USOS calendar to fill this week automatically.")}</p><button onClick={openImport}>{t("Import timetable")}</button></div>}</div>
      <aside className="schedule-aside panel"><p className="section-label">{t("Day summary").toUpperCase()}</p><h3>{dayItems.length ? `${classCount} · ${Math.floor(minutes / 60)}h ${minutes % 60 ? `${minutes % 60}m` : ""}` : schedule.length ? t("Class-free day") : t("No timetable")}</h3><div><span>{t("Selected day")}</span><strong>{new Date(`${weekDays[selected].iso}T12:00:00`).toLocaleDateString(locale, {weekday:"short", day:"numeric", month:"short"})}</strong></div><div><span>{t("First class")}</span><strong>{dayItems[0]?.start || "—"}</strong></div><div><span>{t("Last class ends")}</span><strong>{dayItems.at(-1)?.end || "—"}</strong></div><div><span>{t("Total breaks")}</span><strong>{dayItems.length > 1 ? formatMinutes(breakMinutes) : "—"}</strong></div><div><span>{t("Home round trip")}</span><strong>{liveRoundTrips.length ? `~${formatMinutes(liveRoundTrips[0])}` : dayItems.length > 1 ? "Calculating…" : "—"}</strong></div><div><span>{t("Source")}</span><strong>{schedule.some(item => item.source === "manual") ? t("Imported + manual") : schedule.length ? "USOS / ICS" : t("Not imported")}</strong></div></aside>
    </div>
  </section>;
}

function DeadlinesView({ tasks, toggleTask, added, toggleAdded, deleteAdded, editAdded, openAdd }: { tasks: Task[]; toggleTask: (id: number) => void; added: AddedItem[]; toggleAdded: (id: number) => void; deleteAdded: (id: number) => void; editAdded: (item: AddedItem) => void; openAdd: () => void }) {
  const { t } = useI18n();
  const combined = [...tasks.map(item => ({...item, dueLabel:item.due, dueDetail:"", sortAt:item.sortAt ?? Number.MAX_SAFE_INTEGER, userAdded:false})), ...added.map(item => { const meta = deadlineMeta(item.date, item.time); return {id:item.id,title:item.title,course:item.kind,due:formatDeadline(item.date, item.time),dueLabel:meta.label,dueDetail:meta.detail,tone:meta.tone,sortAt:meta.sortAt,done:Boolean(item.done),userAdded:true}; })].sort((a, b) => Number(a.done) - Number(b.done) || a.sortAt - b.sortAt);
  return <section className="page-view">
    <div className="page-heading"><div><p className="eyebrow">{t("Workload").toUpperCase()}</p><h1>{t("Deadlines")}</h1><p>{t("Everything that needs your attention, in one place.")}</p></div><button className="import-button" onClick={openAdd}><Icon name="plus" size={17}/> {t("Add deadline")}</button></div>
    <div className="deadline-stats"><div><strong>{combined.length}</strong><span>{t("Total")}</span></div><div><strong>{combined.filter(item => !item.done).length}</strong><span>{t("Open")}</span></div><div><strong>{combined.filter(item => item.tone === "red").length}</strong><span>{t("High priority")}</span></div></div>
    <div className="deadline-board deadline-board-clean"><section className="panel"><div className="panel-heading"><div><p className="section-label">{t("Your deadlines").toUpperCase()}</p><h3>{t("Coming up")}</h3></div></div>{combined.length ? combined.map(task => <div className={`deadline-row ${task.done ? "done" : ""}`} key={task.id}><span className={`deadline-date ${task.tone}`}><b>{task.dueLabel}</b><small>{task.dueDetail || t("Added")}</small></span><span><strong>{task.title}</strong><small>{t(task.course)}</small></span><span className="priority">{t(task.tone === "red" ? "High" : task.tone === "amber" ? "Medium" : "Normal")}</span><span className="deadline-actions"><button className={`check-circle ${task.done ? "checked" : ""}`} aria-label={task.done ? "Mark incomplete" : "Mark complete"} onClick={() => task.userAdded ? toggleAdded(task.id) : toggleTask(task.id)}>{task.done && <Icon name="check" size={13}/>}</button>{task.userAdded && <><button className="deadline-edit" onClick={() => editAdded(added.find(item => item.id === task.id)!)}>{t("Edit")}</button><button className="deadline-delete" aria-label={`${t("Delete")} ${task.title}`} onClick={() => deleteAdded(task.id)}>×</button></>}</span></div>) : <div className="schedule-empty deadline-empty"><span><Icon name="flag" size={26}/></span><h3>{t("No deadlines yet")}</h3><p>{t("Your deadlines will appear here after you add them.")}</p><button onClick={openAdd}>{t("Add your first deadline")}</button></div>}</section></div>
  </section>;
}

function MoreView({ dark, setDark, preferences, hasSchedule, openImport, openPanel, onSignOut, changeLanguage }: { dark: boolean; setDark: (value: boolean) => void; preferences: Preferences; hasSchedule: boolean; openImport: () => void; openPanel: (panel: SettingsPanel) => void; onSignOut: () => void; changeLanguage: (language: Language) => void }) {
  const { language, t } = useI18n();
  const enabledAlerts = [preferences.leaveAlerts, preferences.deadlineAlerts, preferences.tomorrowOverview].filter(Boolean).length;
  const items = [
    { icon: "book", title: t("Import university timetable"), copy: t(hasSchedule ? "Connected · saved on this device" : "Connect USOS or an ICS file"), action: openImport },
    { icon: "pin", title: t("Home & university"), copy: `${preferences.home} → ${preferences.universityLocation}`, action: () => openPanel("locations") },
    { icon: "walk", title: t("Route to university"), copy: `Live public transport from ${preferences.home}`, action: () => openPanel("route") },
    { icon: "bus", title: t("Transport pass"), copy: preferences.passStart ? `${preferences.passDays}-day pass · ${preferences.passPrice} zł` : "Add activation, duration and price", action: () => openPanel("transport") },
    { icon: "settings", title: t("Notifications"), copy: `${enabledAlerts} of 3 reminders enabled`, action: () => openPanel("notifications") },
    { icon: "grid", title: t("Log out"), copy: t("Sign out of this account"), action: onSignOut },
  ];
  const initials = preferences.name.split(" ").map(word => word[0]).join("").slice(0, 2).toUpperCase();
  return <section className="page-view"><div className="page-heading"><p className="eyebrow">YOUR SPACE</p><h1>{t("More")}</h1><p>{t("Settings and services that power your daily plan.")}</p></div><div className="more-layout"><section className="profile-card panel"><div className="profile-avatar">{initials}</div><div><h3>{preferences.name}</h3><p>{preferences.programme}</p></div><button onClick={() => openPanel("profile")}>{t("Edit profile")}</button></section><section className="settings-list panel">{items.map(item => <button key={item.title} onClick={item.action}><span className="setting-icon"><Icon name={item.icon}/></span><span><strong>{item.title}</strong><small>{item.copy}</small></span><Icon name="chevron" size={17}/></button>)}<div className="language-row"><span className="setting-icon"><Icon name="globe"/></span><span><strong>{t("Language")}</strong><small>English · Українська · Polski</small></span><div className="language-switch">{(["en","uk","pl"] as const).map(code => <button className={language === code ? "active" : ""} key={code} onClick={() => changeLanguage(code)}>{code.toUpperCase()}</button>)}</div></div><div className="theme-row"><span className="setting-icon"><Icon name="moon"/></span><span><strong>{t("Dark mode")}</strong><small>{t("Reduce glare in the evening")}</small></span><button className={`switch ${dark ? "on" : ""}`} onClick={() => setDark(!dark)} aria-pressed={dark}><i/></button></div><p className="transit-attribution">Routes by <a href="https://transitous.org/sources/" target="_blank" rel="noreferrer">Transitous</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></p></section></div></section>;
}

function SettingsPanelModal({ panel, preferences, notificationPermission, requestNotificationPermission, sendTestNotification, close, save }: { panel: Exclude<SettingsPanel, null>; preferences: Preferences; notificationPermission: DeviceNotificationState; requestNotificationPermission: () => Promise<void>; sendTestNotification: () => void; close: () => void; save: (next: Preferences) => void }) {
  const { language, t } = useI18n();
  const [draft, setDraft] = useState(preferences);
  const [locationStatus, setLocationStatus] = useState("");
  const locationSecure = window.isSecureContext;
  const routeOrigin = preferences.homeLat != null && preferences.homeLon != null ? `${preferences.homeLat},${preferences.homeLon}` : preferences.home;
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(routeOrigin)}&destination=${encodeURIComponent(preferences.universityLocation)}&travelmode=transit&dir_action=navigate`;
  function useCurrentLocation() {
    if (!locationSecure) { setLocationStatus(t("Current location requires a secure connection.")); return; }
    if (!navigator.geolocation) { setLocationStatus(t("Location is not available on this device.")); return; }
    setLocationStatus(t("Finding your address…"));
    navigator.geolocation.getCurrentPosition(async position => {
      const { latitude, longitude } = position.coords;
      let address = t("My current location");
      try {
        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1&accept-language=${language}`);
        if (response.ok) {
          const result = await response.json() as { display_name?: string; address?: Record<string, string> };
          const details = result.address || {};
          const street = [details.road || details.pedestrian || details.residential, details.house_number].filter(Boolean).join(" ");
          const city = details.city || details.town || details.village || details.municipality;
          address = [street, [details.postcode, city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || result.display_name || address;
        }
      } catch { /* Coordinates still provide accurate routes and weather. */ }
      setDraft(current => ({...current, home: address, homeLat: latitude, homeLon: longitude}));
      setLocationStatus(t("Home location updated."));
    }, () => setLocationStatus(t("Location permission was not granted. You can enter your address instead.")), {enableHighAccuracy:true, timeout:10000});
  }
  const content = {
    class: { kicker: "CLASS DETAILS", title: "Project Management", body: <div className="detail-list"><div><span>Topic</span><strong>Risk Management</strong></div><div><span>Professor</span><strong>Prof. Kowalski</strong></div><div><span>Room</span><strong>214 · Main Building</strong></div><div><span>Time</span><strong>10:00–11:30</strong></div></div> },
    route: { kicker: t("Live commute").toUpperCase(), title: `${t("Route to")} ${preferences.university}`, body: <div className="route-detail"><div><Icon name="home"/><span><b>{t("From")}</b> {preferences.home}</span></div><i/><div><Icon name="bus"/><span><b>{t("Mode")}</b> {t("Transitous timetable")} · {preferences.typicalTripMinutes} {t("min fallback")}</span></div><i/><div><Icon name="pin"/><span><b>{t("To")}</b> {preferences.universityLocation}</span></div><a className="maps-button" href={mapsUrl} target="_blank" rel="noreferrer"><Icon name="bus" size={16}/> {t("Open live transit directions")}</a></div> },
    project: { kicker: "ACTIVE PROJECT", title: "HRM Group Project", body: <div className="detail-list"><div><span>Your responsibility</span><strong>Research methodology</strong></div><div><span>Next milestone</span><strong>Outline review · Friday</strong></div><div><span>Team progress</span><strong>62% complete</strong></div></div> },
  } as const;
  if (panel === "class" || panel === "route" || panel === "project") { const item = content[panel]; return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && close()}><section className="add-modal detail-modal"><div className="modal-heading"><div><p className="section-label">{item.kicker}</p><h2>{item.title}</h2></div><button type="button" onClick={close} aria-label={t("Close")}>×</button></div>{item.body}<button className="primary-button" onClick={close}>{t("Done")}</button></section></div>; }
  function submit(event: FormEvent) { event.preventDefault(); save(draft); close(); }
  const titles = { profile: ["Profile", "About you"], locations: ["Travel", "Home & university"], transport: ["Public transport", "Your transport pass"], notifications: ["Reminders", "Notifications"] } as const;
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && close()}><form className="add-modal settings-modal" onSubmit={submit}><div className="modal-heading"><div><p className="section-label">{t(titles[panel][0]).toUpperCase()}</p><h2>{t(titles[panel][1])}</h2></div><button type="button" onClick={close} aria-label={t("Close")}>×</button></div>
    {panel === "profile" && <><label>Name<input value={draft.name} onChange={event => setDraft({...draft, name: event.target.value})}/></label><label>Programme and year<input value={draft.programme} onChange={event => setDraft({...draft, programme: event.target.value})}/></label></>}
    {panel === "locations" && <div className="location-settings"><label>{t("Home location")}<input value={draft.home} onChange={event => setDraft({...draft, home:event.target.value, homeLat:undefined, homeLon:undefined})}/></label><button className="location-button" type="button" onClick={useCurrentLocation}><Icon name="pin" size={16}/> {t(locationSecure ? "Use current location" : "Current location requires HTTPS")}</button>{locationStatus && <p className="location-status">{locationStatus}</p>}<label>{t("University location")}<input value={draft.universityLocation} onChange={event => setDraft({...draft, universityLocation:event.target.value})}/></label><label>{t("Typical one-way trip (minutes)")}<input type="number" min="1" max="240" required value={draft.typicalTripMinutes} onChange={event => setDraft({...draft, typicalTripMinutes:Math.max(1,Math.min(240,Number(event.target.value) || COMMUTE_MINUTES))})}/></label><p className="modal-copy settings-help">{t("Campus uses the public timetable first and this estimate whenever a live route is unavailable.")}</p></div>}
    {panel === "transport" && <><label>Activation date<input type="date" value={draft.passStart} onChange={event => setDraft({...draft, passStart: event.target.value})}/></label><div className="form-grid"><label>Duration<select value={draft.passDays} onChange={event => setDraft({...draft, passDays: event.target.value})}><option value="30">30 days</option><option value="90">90 days</option><option value="365">365 days</option></select></label><label>Price (zł)<input type="number" min="0" value={draft.passPrice} onChange={event => setDraft({...draft, passPrice: event.target.value})}/></label></div>{draft.passStart && <p className="pass-result">Renewal due <strong>{new Date(new Date(draft.passStart).getTime() + Number(draft.passDays) * 86400000).toLocaleDateString("en-GB", {day:"numeric", month:"long", year:"numeric"})}</strong></p>}</>}
    {panel === "notifications" && <><div className={`notification-permission-card ${notificationPermission}`}><span><Icon name="settings" size={19}/></span><div><strong>{t(notificationPermission === "granted" ? "Device alerts are enabled" : notificationPermission === "denied" ? "Device alerts are blocked" : notificationPermission === "unsupported" ? "Device alerts are unavailable" : "Enable device alerts")}</strong><small>{t(notificationPermission === "granted" ? "Campus can show reminders on this device while the app is active." : notificationPermission === "denied" ? "Allow notifications for Campus in your browser or phone settings." : notificationPermission === "unsupported" ? "You will still see reminders inside Campus." : "Allow Campus to show deadline, leave-time and tomorrow reminders.")}</small></div>{notificationPermission === "default" && <button type="button" onClick={requestNotificationPermission}>{t("Enable")}</button>}{notificationPermission === "granted" && <button type="button" onClick={sendTestNotification}>{t("Test")}</button>}</div><div className="notification-options">{[["leaveAlerts","Leave-time alerts","Know when to head out"],["deadlineAlerts","Deadline reminders","One day and two hours before"],["tomorrowOverview","Tomorrow overview","Every evening at 20:00"]].map(([key,title,copy]) => <button type="button" key={key} onClick={() => setDraft({...draft, [key]: !draft[key as keyof Preferences]})}><span><strong>{t(title)}</strong><small>{t(copy)}</small></span><i className={`switch ${draft[key as keyof Preferences] ? "on" : ""}`}><b/></i></button>)}</div><p className="notification-footnote">{t("Missed reminders appear the next time you open Campus. Fully closed background alerts will be added with server push.")}</p></>}
    <button className="primary-button" type="submit">{t("Save changes")}</button>
  </form></div>;
}

function ImportScheduleModal({ close, importSchedule }: { close: () => void; importSchedule: (items: ScheduleItem[], university?: string) => void }) {
  const { t } = useI18n();
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!url.trim()) return;
    setStatus("loading"); setMessage("");
    try {
      const response = await fetch(url.trim());
      if (!response.ok) throw new Error(`${t("Calendar returned")} ${response.status}`);
      const items = parseIcsCalendar(await response.text());
      if (!items.length) throw new Error(t("No upcoming classes were found in this calendar."));
      importSchedule(items, items.find(item => item.university)?.university || universityFromUrl(url)); close();
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : t("The calendar could not be imported."));
    }
  }
  async function importFile(file?: File) {
    if (!file) return;
    const items = parseIcsCalendar(await file.text());
    if (!items.length) { setStatus("error"); setMessage(t("No upcoming classes were found in this file.")); return; }
    importSchedule(items, items.find(item => item.university)?.university); close();
  }
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && close()}><form className="add-modal import-modal" onSubmit={submit}><div className="modal-heading"><div><p className="section-label">{t("Timetable import").toUpperCase()}</p><h2>{t("Connect your USOS calendar")}</h2></div><button type="button" onClick={close} aria-label={t("Close")}>×</button></div><p className="modal-copy">{t("Paste your private iCalendar link from USOS. The link is used once; only the imported classes are saved in this browser.")}</p><label>{t("USOS / ICS calendar URL")}<input autoFocus type="url" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://…/upcoming_ical?…" autoComplete="off"/></label><div className="privacy-note"><Icon name="check" size={15}/><span>{t("We save the timetable, not the private calendar link.")}</span></div>{status === "error" && <p className="import-error" role="alert">{message} {t("Your university may block direct links; importing the downloaded file always works.")}</p>}<button className="primary-button" type="submit" disabled={status === "loading"}>{t(status === "loading" ? "Importing calendar…" : "Import from link")}</button><div className="or-divider"><span>{t("or")}</span></div><label className="file-import">{t("Import a downloaded .ics file")}<input type="file" accept=".ics,text/calendar" onChange={event => importFile(event.target.files?.[0])}/></label></form></div>;
}

function AddChoiceModal({ close, choose }: { close: () => void; choose: (kind: "deadline" | "class" | "exam" | "pickup") => void }) {
  const { t } = useI18n();
  const choices = [{kind:"deadline" as const,icon:"flag",title:"Deadline",copy:"Assignment or project due date"},{kind:"class" as const,icon:"book",title:"Class",copy:"Add a class to your timetable"},{kind:"exam" as const,icon:"calendar",title:"Exam",copy:"Schedule an exam or assessment"},{kind:"pickup" as const,icon:"pin",title:"Pickup",copy:"Collect a document or item"}];
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && close()}><section className="add-modal add-choice-modal"><div className="modal-heading"><div><p className="section-label">{t("Add new")}</p><h2>{t("What are you adding?")}</h2></div><button type="button" onClick={close} aria-label={t("Close")}>×</button></div><div className="add-choice-grid">{choices.map(item => <button key={item.kind} onClick={() => choose(item.kind)}><span><Icon name={item.icon}/></span><strong>{t(item.title)}</strong><small>{t(item.copy)}</small></button>)}</div></section></div>;
}

function ScheduleDetailsModal({ item, close, edit, remove }: { item: ScheduleItem; close: () => void; edit: () => void; remove: () => void }) {
  const { language, t } = useI18n();
  const manual = item.source === "manual";
  const locale = language === "uk" ? "uk-UA" : language === "pl" ? "pl-PL" : "en-GB";
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && close()}><section className="add-modal schedule-details-modal"><div className="modal-heading"><div><p className="section-label">{t(manual ? "Manual entry" : "Imported from USOS").toUpperCase()}</p><h2>{item.title}</h2></div><button type="button" onClick={close} aria-label={t("Close")}>×</button></div><div className="schedule-detail-list"><div><span>{t("Date")}</span><strong>{new Date(`${item.date}T12:00:00`).toLocaleDateString(locale, {weekday:"long", day:"numeric", month:"long", year:"numeric"})}</strong></div><div><span>{t("Time")}</span><strong>{item.start}–{item.end}</strong></div><div><span>{t("Type")}</span><strong>{t(item.type)}</strong></div><div><span>{t("Room")}</span><strong>{item.room}</strong></div><div><span>{t("Location")}</span><strong>{item.location || t("Not specified")}</strong></div>{item.professor && <div><span>{t("Professor")}</span><strong>{item.professor}</strong></div>}{item.topic && <div><span>{t("Topic")}</span><strong>{item.topic}</strong></div>}</div>{manual ? <div className="schedule-detail-actions"><button className="danger-button" onClick={remove}>{t("Delete")}</button><button className="primary-button" onClick={edit}>{t("Edit entry")}</button></div> : <p className="read-only-note"><Icon name="check" size={15}/> {t("Imported entries are read-only. Update them by importing your timetable again.")}</p>}</section></div>;
}

function ManualScheduleModal({ kind, universityLocation, close, save, initial }: { kind: "Class" | "Exam"; universityLocation: string; close: () => void; save: (item: ScheduleItem) => void; initial?: ScheduleItem | null }) {
  const { t } = useI18n();
  const [title, setTitle] = useState(initial?.title || ""); const [topic, setTopic] = useState(initial?.topic || ""); const [professor, setProfessor] = useState(initial?.professor || ""); const [date, setDate] = useState(initial?.date || localIso(new Date())); const [start, setStart] = useState(initial?.start || "09:00"); const [end, setEnd] = useState(initial?.end || "10:30"); const [room, setRoom] = useState(initial?.room === "Online" ? "" : initial?.room || ""); const [online, setOnline] = useState(initial?.location === "Online");
  function submit(event: FormEvent) { event.preventDefault(); if (!title.trim()) return; save({id:initial?.id || `manual-${Date.now()}`,date,start,end,title:title.trim(),type:kind,room:online ? "Online" : room.trim() || "Room TBA",location:online ? "Online" : initial?.location || universityLocation,professor:professor.trim(),topic:topic.trim(),source:"manual"}); close(); }
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && close()}><form className="add-modal manual-schedule-modal" onSubmit={submit}><div className="modal-heading"><div><p className="section-label">{t(kind === "Exam" ? "Manual exam" : "Manual class").toUpperCase()}</p><h2>{t(initial ? kind === "Exam" ? "Edit exam" : "Edit class" : kind === "Exam" ? "Add exam" : "Add class")}</h2></div><button type="button" onClick={close} aria-label={t("Close")}>×</button></div><label>{t(kind === "Exam" ? "Exam name" : "Class name")}<input autoFocus required value={title} onChange={event => setTitle(event.target.value)} placeholder={t(kind === "Exam" ? "e.g. Logistics final exam" : "e.g. Project Management")}/></label><div className="form-grid"><label>{t("Date")}<input required type="date" value={date} onChange={event => setDate(event.target.value)}/></label><label>{t("Room")}<input disabled={online} value={room} onChange={event => setRoom(event.target.value)} placeholder={t("e.g. A5")}/></label><label>{t("Starts")}<input required type="time" value={start} onChange={event => setStart(event.target.value)}/></label><label>{t("Ends")}<input required type="time" value={end} min={start} onChange={event => setEnd(event.target.value)}/></label></div><label>{t("Professor")}<input value={professor} onChange={event => setProfessor(event.target.value)} placeholder={t("Optional")}/></label><label>{t("Topic")}<input value={topic} onChange={event => setTopic(event.target.value)} placeholder={t("Optional")}/></label><button type="button" className={`online-toggle ${online ? "on" : ""}`} onClick={() => setOnline(!online)}><span/><div><strong>{t(kind === "Exam" ? "Online exam" : "Online class")}</strong><small>{t("No campus commute required")}</small></div></button><button className="primary-button" type="submit">{t(initial ? "Save changes" : "Add to schedule")}</button></form></div>;
}

function AddModal({ close, saveItem, initial, defaultKind = "Assignment" }: { close: () => void; saveItem: (item: AddedItem) => void; initial?: AddedItem | null; defaultKind?: string }) {
  const { t } = useI18n();
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const [title, setTitle] = useState(initial?.title || ""); const [kind, setKind] = useState(initial?.kind || defaultKind); const [date, setDate] = useState(initial?.date || localIso(tomorrow)); const [time, setTime] = useState(initial?.time || "23:59");
  function submit(event: FormEvent) { event.preventDefault(); if (!title.trim() || !date) return; saveItem({id: initial?.id || Date.now(), title: title.trim(), kind, date, time, done: initial?.done || false}); close(); }
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && close()}><form className="add-modal" onSubmit={submit}><div className="modal-heading"><div><p className="section-label">{t(initial ? "Edit item" : "Quick add").toUpperCase()}</p><h2>{t(initial ? "Update item" : defaultKind === "Pickup" ? "Add a pickup" : "Add a deadline")}</h2></div><button type="button" onClick={close} aria-label={t("Close")}>×</button></div><label>{t("What do you need to do?")}<input autoFocus required value={title} onChange={e => setTitle(e.target.value)} placeholder={t(defaultKind === "Pickup" ? "e.g. Collect student ID" : "e.g. Finish presentation slides")}/></label><div className="form-grid"><label>{t("Type")}<select value={kind} onChange={e => setKind(e.target.value)}><option value="Assignment">{t("Assignment")}</option><option value="Project">{t("Project")}</option><option value="Pickup">{t("Pickup")}</option></select></label><label>{t("Due date")}<input required type="date" value={date} onChange={e => setDate(e.target.value)}/></label></div><label>{t("Due time")}<input required type="time" value={time} onChange={e => setTime(e.target.value)}/></label><button className="primary-button deadline-submit" type="submit">{t(initial ? "Save changes" : "Add item")}</button></form></div>;
}

function Onboarding({ preferences, save, signOut }: { preferences: Preferences; save: (next: Preferences) => void; signOut: () => void }) {
  const [draft, setDraft] = useState(preferences);
  const [locationStatus, setLocationStatus] = useState("");
  function locate() {
    if (!window.isSecureContext || !navigator.geolocation) { setLocationStatus("Current location will work after the app is hosted on HTTPS. You can type your address for now."); return; }
    setLocationStatus("Finding your location…");
    navigator.geolocation.getCurrentPosition(position => { setDraft(current => ({...current, home:"Current location", homeLat:position.coords.latitude, homeLon:position.coords.longitude})); setLocationStatus("Current location added."); }, () => setLocationStatus("Location permission was not granted."));
  }
  function submit(event: FormEvent) { event.preventDefault(); save({...draft, onboardingComplete:true}); }
  return <main className="onboarding-page"><form className="onboarding-card" onSubmit={submit}><div className="onboarding-top"><div><p className="eyebrow">WELCOME TO CAMPUS</p><h1>Make it yours</h1><p>These details personalize your timetable, commute and daily plan.</p></div><button type="button" onClick={signOut}>Log out</button></div><div className="onboarding-grid"><label>Your name<input autoFocus required value={draft.name} onChange={event => setDraft({...draft,name:event.target.value})} placeholder="e.g. Alex Kowalski"/></label><label>Programme and year<input required value={draft.programme} onChange={event => setDraft({...draft,programme:event.target.value})} placeholder="e.g. Management · Year 2"/></label><label>University name<input required value={draft.university} onChange={event => setDraft({...draft,university:event.target.value})} placeholder="e.g. Vistula University"/></label><label>University address<input required value={draft.universityLocation} onChange={event => setDraft({...draft,universityLocation:event.target.value})} placeholder="e.g. Stokłosy 3, Warszawa"/></label><label className="full-field">Home address<input required value={draft.home} onChange={event => setDraft({...draft,home:event.target.value,homeLat:undefined,homeLon:undefined})} placeholder="Your starting point for weather and commute"/></label></div><button className="location-button" type="button" onClick={locate}><Icon name="pin" size={16}/> Use my current location</button>{locationStatus && <p className="location-status">{locationStatus}</p>}<div className="onboarding-note"><Icon name="check" size={16}/><span>Your information is private to your account. You can change it later in More.</span></div><button className="primary-button" type="submit">Continue to campus</button></form></main>;
}

function CampusApp({ userId, onSignOut }: { userId: string; onSignOut: () => void }) {
  const { language, setLanguage, t } = useI18n();
  const accountKey = (name: string) => `campus:${userId}:${name}`;
  const migrationOwnerKey = "campus:legacy-migration-owner";
  const migrationOwner = localStorage.getItem(migrationOwnerKey);
  if (!migrationOwner) localStorage.setItem(migrationOwnerKey, userId);
  if (!migrationOwner || migrationOwner === userId) ["tasks", "added", "schedule", "preferences", "theme", "location-v2"].forEach(name => {
    const target = accountKey(name); const legacy = `campus:${name}`;
    if (localStorage.getItem(target) === null && localStorage.getItem(legacy) !== null) localStorage.setItem(target, localStorage.getItem(legacy)!);
  });
  const [view, setView] = useState<View>(() => {
    const requested = new URLSearchParams(window.location.search).get("view");
    return requested === "schedule" || requested === "deadlines" || requested === "more" ? requested : "today";
  });
  const [addMode, setAddMode] = useState<AddMode>(null);
  const [editingItem, setEditingItem] = useState<AddedItem | null>(null);
  const [selectedScheduleItem, setSelectedScheduleItem] = useState<ScheduleItem | null>(null);
  const [editingScheduleItem, setEditingScheduleItem] = useState<ScheduleItem | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [settingsPanel, setSettingsPanel] = useState<SettingsPanel>(null);
  const [tasks, setTasks] = useState<Task[]>(() => { try { const saved = JSON.parse(localStorage.getItem(accountKey("tasks")) || "[]"); return Array.isArray(saved) ? saved.filter(task => !sampleTaskTitles.has(task.title)) : initialTasks; } catch { return initialTasks; } });
  const [added, setAdded] = useState<AddedItem[]>(() => { try { const saved = JSON.parse(localStorage.getItem(accountKey("added")) || "[]"); return Array.isArray(saved) ? saved.filter(item => !sampleAddedTitles.has(item.title)) : []; } catch { return []; } });
  const [schedule, setSchedule] = useState<ScheduleItem[]>(() => { try { return JSON.parse(localStorage.getItem(accountKey("schedule")) || "[]"); } catch { return []; } });
  const [preferences, setPreferences] = useState<Preferences>(() => { const defaults: Preferences = { name: "", programme: "", home: "", university: "", universityLocation: "", typicalTripMinutes: COMMUTE_MINUTES, passStart: "", passDays: "30", passPrice: "", leaveAlerts: true, deadlineAlerts: true, tomorrowOverview: true, onboardingComplete: false, language }; try { return {...defaults, ...JSON.parse(localStorage.getItem(accountKey("preferences")) || "{}")}; } catch { return defaults; } });
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({ laptop: true, assignment: false, umbrella: false, bottle: true });
  const [dark, setDark] = useState(() => localStorage.getItem(accountKey("theme")) === "dark");
  const [cloudReady, setCloudReady] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<DeviceNotificationState>(() => "Notification" in window ? Notification.permission : "unsupported");
  const [reminderQueue, setReminderQueue] = useState<CampusReminder[]>([]);
  const [liveCommuteMinutes, setLiveCommuteMinutes] = useState<number | null>(null);
  const [liveCommuteSource, setLiveCommuteSource] = useState<"transitous" | "estimate" | null>(null);
  const [commuteLoading, setCommuteLoading] = useState(false);
  const semester = getSemesterProgress();
  const locale = language === "uk" ? "uk-UA" : language === "pl" ? "pl-PL" : "en-GB";
  const semesterCountdown = semester.state === "upcoming" ? new Intl.RelativeTimeFormat(locale, {numeric:"always"}).format(semester.daysUntil, "day") : "";
  const doneCount = useMemo(() => tasks.filter(task => task.done).length, [tasks]);
  const deadlineTasks = useMemo<Task[]>(() => [...tasks, ...added.map(item => { const meta = deadlineMeta(item.date, item.time); return {id:item.id, title:item.title, course:item.kind, due:meta.label, tone:meta.tone, sortAt:meta.sortAt, done:Boolean(item.done)}; })].filter(item => !item.done).sort((a, b) => (a.sortAt ?? Number.MAX_SAFE_INTEGER) - (b.sortAt ?? Number.MAX_SAFE_INTEGER)).slice(0, 3), [tasks, added]);
  useEffect(() => {
    let active = true;
    supabase.from("user_app_state").select("tasks,added,schedule,preferences").eq("user_id", userId).maybeSingle().then(({ data, error }) => {
      if (!active) return;
      if (error) { console.warn("Cloud sync is waiting for the Supabase schema.", error.message); return; }
      if (data) {
        setTasks(Array.isArray(data.tasks) ? data.tasks as unknown as Task[] : []);
        setAdded(Array.isArray(data.added) ? data.added as unknown as AddedItem[] : []);
        setSchedule(Array.isArray(data.schedule) ? data.schedule as unknown as ScheduleItem[] : []);
        if (data.preferences && typeof data.preferences === "object") setPreferences(current => ({...current, ...data.preferences as Partial<Preferences>}));
      }
      setCloudReady(true);
    });
    return () => { active = false; };
  }, [userId]);
  useEffect(() => {
    if (!cloudReady) return;
    const timer = window.setTimeout(() => { supabase.from("user_app_state").upsert({user_id:userId, tasks, added, schedule, preferences, updated_at:new Date().toISOString()}).then(({ error }) => { if (error) console.warn("Cloud sync failed.", error.message); }); }, 500);
    return () => window.clearTimeout(timer);
  }, [cloudReady, userId, tasks, added, schedule, preferences]);
  useEffect(() => { localStorage.setItem(accountKey("tasks"), JSON.stringify(tasks)); }, [tasks]);
  useEffect(() => { localStorage.setItem(accountKey("added"), JSON.stringify(added)); }, [added]);
  useEffect(() => { localStorage.setItem(accountKey("schedule"), JSON.stringify(schedule)); }, [schedule]);
  useEffect(() => { localStorage.setItem(accountKey("preferences"), JSON.stringify(preferences)); }, [preferences]);
  useEffect(() => { if (preferences.language && preferences.language !== language) setLanguage(preferences.language); }, [preferences.language]);
  useEffect(() => {
    const controller = new AbortController();
    const latitude = preferences.homeLat ?? 52.2297;
    const longitude = preferences.homeLon ?? 21.0122;
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,precipitation,weather_code&timezone=auto`, {signal: controller.signal}).then(response => response.ok ? response.json() : Promise.reject(new Error("Weather unavailable"))).then(data => setWeather({temperature:data.current.temperature_2m, precipitation:data.current.precipitation, code:data.current.weather_code, location:preferences.home})).catch(error => { if (error.name !== "AbortError") setWeather(null); });
    return () => controller.abort();
  }, [preferences.home, preferences.homeLat, preferences.homeLon]);
  useEffect(() => {
    const controller = new AbortController();
    const today = localIso(new Date());
    const firstPhysicalClass = schedule.find(item => item.date === today && !isOnlineClass(item));
    if (!cloudReady || !firstPhysicalClass || !preferences.home.trim() || !preferences.universityLocation.trim()) {
      setLiveCommuteMinutes(null);
      setLiveCommuteSource(null);
      setCommuteLoading(false);
      return () => controller.abort();
    }
    const origin = preferences.homeLat != null && preferences.homeLon != null ? `${preferences.homeLat},${preferences.homeLon}` : preferences.home;
    setCommuteLoading(true);
    fetchTravelTimes([{id:"next-campus", origin, destination:preferences.universityLocation, arrivalTime:scheduleTime(firstPhysicalClass.date, firstPhysicalClass.start)}], preferences.typicalTripMinutes, controller.signal)
      .then(results => { setLiveCommuteMinutes(results[0]?.minutes ?? null); setLiveCommuteSource(results[0]?.source ?? null); })
      .catch(error => { if (error.name !== "AbortError") { setLiveCommuteMinutes(preferences.typicalTripMinutes); setLiveCommuteSource("estimate"); } })
      .finally(() => { if (!controller.signal.aborted) setCommuteLoading(false); });
    return () => controller.abort();
  }, [cloudReady, schedule, preferences.home, preferences.homeLat, preferences.homeLon, preferences.universityLocation, preferences.typicalTripMinutes]);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", dark ? "#11121d" : "#f4f5f9"); localStorage.setItem(accountKey("theme"), dark ? "dark" : "light"); }, [dark]);
  useEffect(() => {
    if (!cloudReady || !preferences.onboardingComplete) return;
    const seenKey = `campus:${userId}:reminders-seen`;
    const checkReminders = () => {
      let seen = new Set<string>();
      try { seen = new Set(JSON.parse(localStorage.getItem(seenKey) || "[]")); } catch { /* Start with a clean reminder history. */ }
      const due = collectDueReminders(schedule, added, preferences, new Date(), liveCommuteMinutes ?? COMMUTE_MINUTES, language).filter(reminder => !seen.has(reminder.id));
      if (!due.length) return;
      due.forEach(reminder => seen.add(reminder.id));
      localStorage.setItem(seenKey, JSON.stringify([...seen].slice(-250)));
      setReminderQueue(current => [...current, ...due.filter(reminder => !current.some(existing => existing.id === reminder.id))]);
      due.forEach(reminder => { void showDeviceNotification(reminder); });
    };
    checkReminders();
    const timer = window.setInterval(checkReminders, 30000);
    const checkWhenVisible = () => { if (document.visibilityState === "visible") checkReminders(); };
    document.addEventListener("visibilitychange", checkWhenVisible);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", checkWhenVisible); };
  }, [cloudReady, schedule, added, preferences, language, userId, liveCommuteMinutes]);
  if (!cloudReady) return <main className="auth-page"><div className="auth-loading">Loading your campus…</div></main>;
  if (!preferences.onboardingComplete) return <Onboarding preferences={preferences} save={setPreferences} signOut={onSignOut}/>;
  function navigate(next: View) { setView(next); window.scrollTo({top: 0, behavior: "smooth"}); }
  const toggleTask = (id: number) => setTasks(items => items.map(item => item.id === id ? {...item, done: !item.done} : item));
  const toggleAdded = (id: number) => setAdded(items => items.map(item => item.id === id ? {...item, done: !item.done} : item));
  const toggleDeadline = (id: number) => { toggleTask(id); toggleAdded(id); };
  async function requestNotificationPermission() {
    if (!("Notification" in window)) { setNotificationPermission("unsupported"); return; }
    const result = await Notification.requestPermission();
    setNotificationPermission(result);
    if (result === "granted") await showDeviceNotification({ id: "campus-enabled", title: t("Campus reminders are on"), body: t("You will receive the reminders enabled below."), view: "today" });
  }
  function sendTestNotification() {
    void showDeviceNotification({ id: `campus-test-${Date.now()}`, title: t("Test reminder"), body: t("Campus notifications are working on this device."), view: "today" });
  }
  return <div className="app-shell">
    <aside className="sidebar"><button className="brand" onClick={() => navigate("today")} aria-label="Campus home"><span><Icon name="book" size={19}/></span><strong>campus</strong></button><nav><NavButton active={view === "today"} icon="sun" label={t("Today")} onClick={() => navigate("today")}/><NavButton active={view === "schedule"} icon="calendar" label={t("Schedule")} onClick={() => navigate("schedule")}/><button className="add-button" onClick={() => setAddMode("choose")}><Icon name="plus"/><span>{t("Add new")}</span></button><NavButton active={view === "deadlines"} icon="flag" label={t("Deadlines")} onClick={() => navigate("deadlines")}/><NavButton active={view === "more"} icon="grid" label={t("More")} onClick={() => navigate("more")}/></nav><div className="semester-card"><span>{t("Semester progress").toUpperCase()}</span><div><i style={{width:`${semester.percent}%`}}/></div><p>{semester.state === "upcoming" ? <><b>{t("Semester starts")}</b> {semesterCountdown}</> : semester.state === "complete" ? <b>{t("Semester complete")}</b> : <><b>{t("Week")} {semester.week}</b> {t("of")} {semester.totalWeeks}</>}</p></div><button className="sidebar-profile" onClick={() => navigate("more")}><span>{preferences.name.split(" ").map(word => word[0]).join("").slice(0,2).toUpperCase()}</span><div><strong>{preferences.name.split(" ")[0]}</strong><small>{doneCount ? `${doneCount} task${doneCount > 1 ? "s" : ""} done` : preferences.programme}</small></div><Icon name="chevron" size={15}/></button></aside>
    <main className="main-content"><header className="mobile-header"><button className="brand" onClick={() => navigate("today")}><span><Icon name="book" size={18}/></span><strong>campus</strong></button><button className="avatar-button" onClick={() => navigate("more")}>{preferences.name.split(" ").map(word => word[0]).join("").slice(0,2).toUpperCase()}</button></header>{view === "today" && <TodayView tasks={deadlineTasks} toggleTask={toggleDeadline} checklist={checklist} toggleChecklist={key => setChecklist(items => ({...items, [key]: !items[key]}))} goSchedule={() => navigate("schedule")} goDeadlines={() => navigate("deadlines")} openPanel={setSettingsPanel} schedule={schedule} preferences={preferences} weather={weather} commuteMinutes={liveCommuteMinutes} commuteSource={liveCommuteSource} commuteLoading={commuteLoading}/>} {view === "schedule" && <ScheduleView schedule={schedule} preferences={preferences} openImport={() => setShowImport(true)} openItem={setSelectedScheduleItem}/>} {view === "deadlines" && <DeadlinesView tasks={tasks} toggleTask={toggleTask} added={added} toggleAdded={toggleAdded} deleteAdded={id => setAdded(items => items.filter(item => item.id !== id))} editAdded={item => { setEditingItem(item); setAddMode(null); }} openAdd={() => setAddMode("deadline")}/>} {view === "more" && <MoreView dark={dark} setDark={setDark} preferences={preferences} hasSchedule={schedule.length > 0} openImport={() => setShowImport(true)} openPanel={setSettingsPanel} onSignOut={onSignOut} changeLanguage={next => { setLanguage(next); setPreferences(current => ({...current, language:next})); }}/>}<footer>Campus Companion · Built for busy student days</footer></main>
    <nav className="bottom-nav"><NavButton active={view === "today"} icon="sun" label={t("Today")} onClick={() => navigate("today")}/><NavButton active={view === "schedule"} icon="calendar" label={t("Schedule")} onClick={() => navigate("schedule")}/><button className="mobile-add" onClick={() => setAddMode("choose")} aria-label={t("Add new")}><Icon name="plus" size={25}/></button><NavButton active={view === "deadlines"} icon="flag" label={t("Deadlines")} onClick={() => navigate("deadlines")}/><NavButton active={view === "more"} icon="grid" label={t("More")} onClick={() => navigate("more")}/></nav>
    {reminderQueue[0] && <aside className={`reminder-toast ${reminderQueue[0].kind}`} role="status"><span className="reminder-toast-icon"><Icon name={reminderQueue[0].kind === "deadline" ? "flag" : reminderQueue[0].kind === "leave" ? "walk" : "sun"} size={19}/></span><div><strong>{reminderQueue[0].title}</strong><p>{reminderQueue[0].body}</p><button onClick={() => { navigate(reminderQueue[0].view); setReminderQueue(current => current.slice(1)); }}>{t("View reminder")}</button></div><button className="reminder-dismiss" aria-label={t("Dismiss")} onClick={() => setReminderQueue(current => current.slice(1))}>×</button></aside>}
    {addMode === "choose" && <AddChoiceModal close={() => setAddMode(null)} choose={setAddMode}/>}
    {(addMode === "deadline" || addMode === "pickup" || editingItem) && <AddModal initial={editingItem} defaultKind={addMode === "pickup" ? "Pickup" : "Assignment"} close={() => { setAddMode(null); setEditingItem(null); }} saveItem={item => setAdded(items => editingItem ? items.map(existing => existing.id === item.id ? item : existing) : [item, ...items])}/>}
    {selectedScheduleItem && <ScheduleDetailsModal item={selectedScheduleItem} close={() => setSelectedScheduleItem(null)} edit={() => { setEditingScheduleItem(selectedScheduleItem); setSelectedScheduleItem(null); }} remove={() => { if (window.confirm(`Delete ${selectedScheduleItem.title}?`)) { setSchedule(items => items.filter(item => item.id !== selectedScheduleItem.id)); setSelectedScheduleItem(null); } }}/>}
    {(addMode === "class" || addMode === "exam" || editingScheduleItem) && <ManualScheduleModal initial={editingScheduleItem} kind={editingScheduleItem?.type.toLowerCase() === "exam" || addMode === "exam" ? "Exam" : "Class"} universityLocation={preferences.universityLocation} close={() => { setAddMode(null); setEditingScheduleItem(null); }} save={item => { setSchedule(items => (editingScheduleItem ? items.map(existing => existing.id === item.id ? item : existing) : [...items, item]).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`))); setView("schedule"); }}/>}
    {showImport && <ImportScheduleModal close={() => setShowImport(false)} importSchedule={(items, university) => { setSchedule(items); if (university) setPreferences(current => ({...current, university})); setView("schedule"); }}/>}
    {settingsPanel && <SettingsPanelModal panel={settingsPanel} preferences={preferences} notificationPermission={notificationPermission} requestNotificationPermission={requestNotificationPermission} sendTestNotification={sendTestNotification} close={() => setSettingsPanel(null)} save={setPreferences}/>}
  </div>;
}

function CineDayAppContent() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => { setSession(nextSession); setLoading(false); });
    return () => data.subscription.unsubscribe();
  }, []);
  if (loading) return <main className="auth-page"><div className="auth-loading">Loading campus…</div></main>;
  if (!session) return <AuthScreen/>;
  return <CampusApp userId={session.user.id} onSignOut={() => supabase.auth.signOut()}/>;
}

export function CineDayApp() {
  if (window.location.pathname === "/admin") return <AdminPage/>;
  return <LanguageProvider><CineDayAppContent/></LanguageProvider>;
}
