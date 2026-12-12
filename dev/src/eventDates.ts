import type { Event } from "../../shared/events";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Today on the phone's own clock, as "YYYY-MM-DD". */
export function todayISO(ms = Date.now()): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** "2026-12-08" → "Dec 8". */
export function dayText(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1] ?? "?"} ${d}`;
}

/** "Dec 8 – Dec 21", or just "Dec 14" for a one-day event. */
export const rangeText = (start: string, end: string) =>
  start === end ? dayText(start) : `${dayText(start)} – ${dayText(end)}`;

export type EventGroups = { now: Event[]; upcoming: Event[]; ended: Event[] };

// Splits events by today: running (the last day still counts), still to come, and over.
export function groupEvents(events: Event[], today: string): EventGroups {
  const byStart = [...events].sort((a, b) => a.start.localeCompare(b.start));
  return {
    now: byStart.filter((e) => e.start <= today && e.end >= today),
    upcoming: byStart.filter((e) => e.start > today),
    ended: byStart.filter((e) => e.end < today),
  };
}
