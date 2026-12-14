// When events are on, by the phone's own clock and calendar, and which ones E-Laag's Home banner
// shows. Shared, so E-laag: Dev's "On E-Laag now" card always agrees with what phones show.
import type { Activity, Event } from "./events";

const pad = (n: number) => String(n).padStart(2, "0");

/** The phone's own calendar date (not UTC), as "YYYY-MM-DD". */
export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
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

/** The day before `now`, on the phone's calendar. */
export const yesterdayOf = (now: Date) => dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));

/** True while one of yesterday's activities runs past midnight into this morning. */
export const lastNightStillOn = (e: Event, now: Date) => {
  const yesterday = yesterdayOf(now);
  return e.activities.some((a) => a.date === yesterday && isActivityNow(a, now));
};

/** True once the event's last day is over (a last-night activity still running counts as not over). */
export const eventHasEnded = (e: Event, now: Date) => e.end < dateKey(now) && !lastNightStillOn(e, now);

/** True before the event's first day. */
export const notStarted = (e: Event, now: Date) => e.start > dateKey(now);

/** True for an ended event Dev kept on the banner (and didn't hide). */
export const keptAfterEnd = (e: Event) => e.bannerKeep === true && e.bannerHidden !== true;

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
