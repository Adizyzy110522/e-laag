// Events happening around Leyte (fiestas, bazaars, night markets). Their shape and rules live
// in shared/events.ts; these helpers turn an event into what E-Laag's screens show.
import type { Activity, Event } from "../../../shared/events";
import { clockText } from "../../../shared/time";

const pad = (n: number) => String(n).padStart(2, "0");

/** The phone's own calendar date (not UTC), as "YYYY-MM-DD". */
export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The events running today, first and last day included, in the order given. */
export function eventsToday(events: Event[], now: Date): Event[] {
  const today = dateKey(now);
  // "YYYY-MM-DD" strings sort the same way as the dates they stand for
  return events.filter((e) => e.start <= today && today <= e.end);
}

// Fixed English names, so the app reads the same whatever the phone's language
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Ends today" on the last day, otherwise "Until Jan 20". */
export function eventWhen(e: Event, now: Date): string {
  if (e.end === dateKey(now)) return "Ends today";
  const [, m, d] = e.end.split("-").map(Number);
  return `Until ${MONTHS[m - 1]} ${d}`;
}

/** "2026-12-08" → "Dec 8". */
export function dayText(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** "Dec 8 – Dec 21", or just "Dec 12" for a one-day event. */
export const rangeText = (start: string, end: string) =>
  start === end ? dayText(start) : `${dayText(start)} – ${dayText(end)}`;

const notStarted = (e: Event, now: Date) => e.start > dateKey(now);

/** True for an ended event Dev kept on the banner (and didn't hide). */
const keptAfterEnd = (e: Event) => e.bannerKeep === true && e.bannerHidden !== true;

/**
 * The events Home's banner shows, in order: the ones on today (as given), then the ones coming
 * up (soonest first, however far ahead), then ended ones Dev chose to keep (latest ended first).
 * Dev can hide any event from the banner; an ended one leaves on its own unless kept.
 */
export function homeEvents(events: Event[], now: Date): Event[] {
  const shown = events.filter((e) => e.bannerHidden !== true);
  const ended = shown.filter((e) => eventHasEnded(e, now));
  const live = shown.filter((e) => !ended.includes(e));
  return [
    ...live.filter((e) => !notStarted(e, now)),
    ...live.filter((e) => notStarted(e, now)).sort((a, b) => a.start.localeCompare(b.start)),
    ...ended.filter(keptAfterEnd).sort((a, b) => b.end.localeCompare(a.end)),
  ];
}

/** The card's small label: "Happening today", "Coming up · Jan 5" before it starts, or "Ended · Dec 13" after. */
export const cardLabel = (e: Event, now: Date) =>
  eventHasEnded(e, now) ? `Ended · ${dayText(e.end)}` : notStarted(e, now) ? `Coming up · ${dayText(e.start)}` : "Happening today";

/** The card's when: "Until Dec 14" while it's on, otherwise its dates ("Jan 5 – Jan 14"). */
export const cardWhen = (e: Event, now: Date) =>
  notStarted(e, now) || eventHasEnded(e, now) ? rangeText(e.start, e.end) : eventWhen(e, now);

/**
 * The events an area's page lists: that town's events that haven't ended, the ones on now
 * first, then the rest by start date (soonest first). Unlike Home, there's no 30-day limit.
 */
export function areaEvents(events: Event[], areaId: string, now: Date): Event[] {
  return events
    .filter((e) => e.areaId === areaId && !eventHasEnded(e, now))
    .sort((a, b) => Number(notStarted(a, now)) - Number(notStarted(b, now)) || a.start.localeCompare(b.start));
}

/**
 * An event card's label: "On now · Until Dec 14", "Coming up · Jan 5 – Jan 14", or (for a kept
 * ended event pinned on All events) "Ended · Dec 12 – Dec 13".
 */
export const areaEventLabel = (e: Event, now: Date) =>
  eventHasEnded(e, now)
    ? `Ended · ${rangeText(e.start, e.end)}`
    : notStarted(e, now)
      ? `Coming up · ${rangeText(e.start, e.end)}`
      : `On now · ${eventWhen(e, now)}`;

/**
 * The All events page's list: the event the Home banner was showing pinned first (when it's
 * still there and hasn't ended, or Dev kept it on the banner after it ended), then the rest on now, then the rest coming up by start date.
 * Ended events are left out, and the pinned one isn't repeated below.
 */
export function allEvents(
  events: Event[],
  firstId: string | undefined,
  now: Date,
): { first: Event | null; onNow: Event[]; comingUp: Event[] } {
  const live = events.filter((e) => !eventHasEnded(e, now));
  // The banner's event, even an ended one Dev kept there, so the tap always lands on it
  const first = events.find((e) => e.id === firstId && (live.includes(e) || keptAfterEnd(e))) ?? null;
  const rest = live.filter((e) => e !== first);
  return {
    first,
    onNow: rest.filter((e) => !notStarted(e, now)),
    comingUp: rest.filter((e) => notStarted(e, now)).sort((a, b) => a.start.localeCompare(b.start)),
  };
}

// The day before `now`, on the phone's calendar.
const yesterdayOf = (now: Date) => dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));

// True while one of yesterday's activities runs past midnight into this morning.
const lastNightStillOn = (e: Event, now: Date) => {
  const yesterday = yesterdayOf(now);
  return e.activities.some((a) => a.date === yesterday && isActivityNow(a, now));
};

/** True once the event's last day is over (a last-night activity still running counts as not over). */
export const eventHasEnded = (e: Event, now: Date) => e.end < dateKey(now) && !lastNightStillOn(e, now);

/**
 * The day the schedule opens on: today while the event runs, else its first or last day. Just
 * after midnight, while last night's activity still runs, it opens on last night instead.
 */
export function startingDay(e: Event, now: Date): string {
  const yesterday = yesterdayOf(now);
  if (yesterday >= e.start && yesterday <= e.end && lastNightStillOn(e, now)) return yesterday;
  const today = dateKey(now);
  if (today < e.start) return e.start;
  if (today > e.end) return e.end;
  return today;
}

export type Month = { year: number; month: number; weeks: (string | null)[][] };

/** Every calendar month from `start` to `end`, as Sunday-first weeks of dates (blank = null). */
export function monthsOf(start: string, end: string): Month[] {
  const [sy, sm] = start.split("-").map(Number);
  const [ey, em] = end.split("-").map(Number);
  const months: Month[] = [];
  for (let y = sy, m = sm; y < ey || (y === ey && m <= em); m === 12 ? ((y += 1), (m = 1)) : (m += 1)) {
    const first = new Date(y, m - 1, 1).getDay(); // 0 = Sunday
    const length = new Date(y, m, 0).getDate();
    const cells: (string | null)[] = [...Array(first).fill(null)];
    for (let d = 1; d <= length; d++) cells.push(`${y}-${pad(m)}-${pad(d)}`);
    while (cells.length % 7) cells.push(null);
    const weeks: (string | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    months.push({ year: y, month: m, weeks });
  }
  return months;
}

/** One day's activities: the big one (featured, else the earliest) and the rest by time. */
export function dayActivities(e: Event, day: string): { main?: Activity; rest: Activity[] } {
  const list = e.activities.filter((a) => a.date === day).sort((a, b) => a.time.localeCompare(b.time));
  const main = list.find((a) => a.featured) ?? list[0];
  return { main, rest: list.filter((a) => a !== main) };
}

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

// An activity with no end time counts as happening for its first hour.
const NO_END_MINUTES = 60;

/** True while the activity is happening. An end time earlier than the start is the next morning. */
export function isActivityNow(a: Activity, now: Date): boolean {
  const [y, m, d] = a.date.split("-").map(Number);
  const start = new Date(y, m - 1, d, 0, minutes(a.time)).getTime();
  let end: number;
  if (!a.endTime) end = start + NO_END_MINUTES * 60_000;
  else {
    const endMin = minutes(a.endTime);
    end = new Date(y, m - 1, d + (endMin < minutes(a.time) ? 1 : 0), 0, endMin).getTime();
  }
  const t = now.getTime();
  return start <= t && t < end;
}

const clockOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return clockText({ h, m });
};

/** "3:00 PM", or "6:00 PM – 2:00 AM" when it has an end time. */
export const timeText = (a: Activity) => (a.endTime ? `${clockOf(a.time)} – ${clockOf(a.endTime)}` : clockOf(a.time));
