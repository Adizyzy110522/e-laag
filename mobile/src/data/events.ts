// Events happening around Leyte (fiestas, bazaars, night markets). Like places and areas,
// these are data: the Dev app will add and edit them later.

/** One event. `start` and `end` are calendar dates ("YYYY-MM-DD"), and both days count. */
export type LocalEvent = {
  id: string;
  title: string;
  image: string;
  start: string;
  end: string;
  areaId: string;
  /** Set when the event happens at one place; otherwise it covers the whole area. */
  placeId?: string;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** The phone's own calendar date (not UTC), as "YYYY-MM-DD". */
export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The events running today, first and last day included, in the order given. */
export function eventsToday(events: LocalEvent[], now: Date): LocalEvent[] {
  const today = dateKey(now);
  // "YYYY-MM-DD" strings sort the same way as the dates they stand for
  return events.filter((e) => e.start <= today && today <= e.end);
}

/** Where tapping an event takes you: its place, or its area when it's area-wide. */
export function eventHref(e: LocalEvent): string {
  return e.placeId ? `/place/${e.placeId}` : `/area/${e.areaId}`;
}

// Fixed English names, so the card reads the same whatever the phone's language
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Ends today" on the last day, otherwise "Until Jan 20". */
export function eventWhen(e: LocalEvent, now: Date): string {
  if (e.end === dateKey(now)) return "Ends today";
  const [, m, d] = e.end.split("-").map(Number);
  return `Until ${MONTHS[m - 1]} ${d}`;
}
