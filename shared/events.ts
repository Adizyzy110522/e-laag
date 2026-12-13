// Events (fiestas, bazaars, night markets): what one looks like and the rules every app and the
// backend agree on, just like shared/places.ts does for places.

export const EVENT_TITLE_MAX = 80;
export const EVENT_DETAILS_MAX = 2000;
export const ACTIVITY_TITLE_MAX = 80;
export const SPONSOR_MAX = 80;
// Every event is downloaded on every update, so these keep the download small on weak signal.
export const EVENT_IMAGES_MAX = 12;
export const EVENT_ACTIVITIES_MAX = 50;
export const EVENT_PARTNERS_MAX = 30;
export const EVENT_SPONSORS_MAX = 30;

/** One thing happening during the event. `time`/`endTime` are "HH:MM" (24-hour). */
export type Activity = {
  title: string;
  date: string; // "YYYY-MM-DD", one of the event's days
  time: string;
  /** Earlier than `time` means it runs past midnight into the next morning. */
  endTime?: string;
  venue: string; // where within the event, e.g. "Plaza stage"
  image?: string;
  /** The big card for its day. */
  featured?: boolean;
};

export type Event = {
  id: string;
  areaId: string;
  title: string;
  images: string[];
  start: string; // "YYYY-MM-DD"
  end: string; // "YYYY-MM-DD", both days count
  details: string;
  activities: Activity[];
  partnerPlaceIds: string[];
  sponsors: string[];
  /** Dev took it off E-Laag's Home banner (it still shows everywhere else). */
  bannerHidden?: boolean;
  /** Dev keeps it on the banner, labelled Ended, after its last day (it leaves on its own otherwise). */
  bannerKeep?: boolean;
};

export type EventInput = Omit<Event, "id">;
export type EventCheck = { ok: true; event: EventInput } | { ok: false; errors: Record<string, string> };

export const OUTSIDE_EVENT = "This day is no longer part of the event.";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** True for a real calendar date written as "YYYY-MM-DD". */
export function isDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Every day of the event, first and last included. */
export function eventDays(start: string, end: string): string[] {
  if (!isDate(start) || !isDate(end) || end < start) return [];
  const days: string[] = [];
  const [y, m, d] = start.split("-").map(Number);
  for (let t = Date.UTC(y, m - 1, d); ; t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    if (day > end) break;
    days.push(day);
  }
  return days;
}

// Checks anything that claims to be an event and hands back a tidy copy: text trimmed, missing
// lists turned into []. Errors are keyed by field path ("activities.2.time") for the editor.
// `townIds`: the towns the event may be in, as for validatePlace. Without it, any town id passes.
export function validateEvent(input: unknown, townIds?: readonly string[]): EventCheck {
  if (!isObj(input)) return { ok: false, errors: { event: "Expected an event object." } };
  const errors: Record<string, string> = {};

  const text = (v: unknown, key: string, max: number): string => {
    if (v === undefined || v === null) return "";
    if (typeof v !== "string") {
      errors[key] = "Must be text.";
      return "";
    }
    const s = v.trim();
    if (s.length > max) errors[key] = `Keep it under ${max} characters.`;
    return s;
  };
  const listOf = (v: unknown, key: string, max: number): unknown[] => {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) {
      errors[key] = "Must be a list.";
      return [];
    }
    if (v.length > max) errors[key] = `At most ${max}.`;
    return v;
  };

  const title = text(input.title, "title", EVENT_TITLE_MAX);
  if (!title && !errors.title) errors.title = "Title is required.";

  const areaId = input.areaId;
  if (areaId === undefined || areaId === null || areaId === "") errors.areaId = "Town is required.";
  else if (typeof areaId !== "string" || (townIds && !townIds.includes(areaId))) errors.areaId = "Unknown town.";

  const start = input.start;
  const end = input.end;
  if (!isDate(start)) errors.start = "Pick a start date.";
  if (!isDate(end)) errors.end = "Pick an end date.";
  if (isDate(start) && isDate(end) && end < start) errors.end = "The end can't be before the start.";
  const days = new Set(isDate(start) && isDate(end) ? eventDays(start, end) : []);

  const details = text(input.details, "details", EVENT_DETAILS_MAX);

  const images: string[] = [];
  listOf(input.images, "images", EVENT_IMAGES_MAX).forEach((x) => {
    if (typeof x !== "string") errors.images = "Has an item in the wrong shape.";
    else if (x.trim()) images.push(x.trim());
  });

  const activities: Activity[] = [];
  const featuredDays = new Set<string>();
  listOf(input.activities, "activities", EVENT_ACTIVITIES_MAX).forEach((raw, i) => {
    const k = `activities.${i}`;
    if (!isObj(raw)) {
      errors[k] = "Has an item in the wrong shape.";
      return;
    }
    const a: Activity = {
      title: text(raw.title, `${k}.title`, ACTIVITY_TITLE_MAX),
      date: typeof raw.date === "string" ? raw.date : "",
      time: typeof raw.time === "string" ? raw.time : "",
      venue: text(raw.venue, `${k}.venue`, EVENT_TITLE_MAX),
    };
    if (!a.title && !errors[`${k}.title`]) errors[`${k}.title`] = "Name the activity.";
    if (!isDate(a.date)) errors[`${k}.date`] = "Pick a day.";
    else if (days.size > 0 && !days.has(a.date)) errors[`${k}.date`] = OUTSIDE_EVENT;
    if (!TIME.test(a.time)) errors[`${k}.time`] = "Pick a start time.";
    if (raw.endTime !== undefined && raw.endTime !== null && raw.endTime !== "") {
      if (typeof raw.endTime !== "string" || !TIME.test(raw.endTime)) errors[`${k}.endTime`] = "Pick an end time.";
      else if (raw.endTime === a.time) errors[`${k}.endTime`] = "The end time must differ from the start.";
      else a.endTime = raw.endTime;
    }
    if (typeof raw.image === "string" && raw.image.trim()) a.image = raw.image.trim();
    if (raw.featured === true) {
      if (featuredDays.has(a.date)) errors[`${k}.featured`] = "Only one main activity per day.";
      featuredDays.add(a.date);
      a.featured = true;
    }
    activities.push(a);
  });

  const partnerPlaceIds: string[] = [];
  listOf(input.partnerPlaceIds, "partnerPlaceIds", EVENT_PARTNERS_MAX).forEach((x) => {
    if (typeof x !== "string" || !x) errors.partnerPlaceIds = "Has an item in the wrong shape.";
    else if (partnerPlaceIds.includes(x)) errors.partnerPlaceIds = "A place is listed twice.";
    else partnerPlaceIds.push(x);
  });

  const sponsors: string[] = [];
  listOf(input.sponsors, "sponsors", EVENT_SPONSORS_MAX).forEach((x, i) => {
    const s = text(x, `sponsors.${i}`, SPONSOR_MAX);
    if (s) sponsors.push(s);
  });

  // The Home banner settings: on, off or missing. Only "on" is stored, so events saved before
  // these settings existed look exactly the same.
  const flag = (key: "bannerHidden" | "bannerKeep") => {
    const v = input[key];
    if (v !== undefined && v !== null && typeof v !== "boolean") errors[key] = "Must be on or off.";
    return v === true;
  };
  const bannerHidden = flag("bannerHidden");
  const bannerKeep = flag("bannerKeep");

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    event: {
      areaId: areaId as string,
      title,
      images,
      start: start as string,
      end: end as string,
      details,
      activities,
      partnerPlaceIds,
      sponsors,
      ...(bannerHidden ? { bannerHidden } : {}),
      ...(bannerKeep ? { bannerKeep } : {}),
    },
  };
}
