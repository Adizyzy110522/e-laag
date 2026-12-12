import { isDate, type Activity, type Event, type EventInput } from "../../shared/events";

// One activity as the editor holds it. Optional parts are "" (or false) while empty, and `key`
// keeps each row's identity steady while rows are added, removed or reordered.
export type ActivityRow = {
  key: string;
  title: string;
  date: string;
  time: string;
  endTime: string;
  venue: string;
  image: string;
  featured: boolean;
};

// What the event editor holds while the owner types.
export type EventForm = {
  title: string;
  areaId: string; // "" until a town is picked
  start: string; // "YYYY-MM-DD", "" until picked
  end: string;
  details: string;
  images: string[]; // the first is the cover
  activities: ActivityRow[];
  partnerPlaceIds: string[];
  sponsors: string[];
  bannerHidden: boolean; // taken off E-Laag's Home banner
  bannerKeep: boolean; // stays on the banner, labelled Ended, after its last day
};

let counter = 0;
const nextKey = () => `activity-row-${++counter}`;

export const emptyEventForm = (): EventForm => ({
  title: "",
  areaId: "",
  start: "",
  end: "",
  details: "",
  images: [],
  activities: [],
  partnerPlaceIds: [],
  sponsors: [],
  bannerHidden: false,
  bannerKeep: false,
});

/** A blank activity on the given day. */
export const newActivity = (date: string): ActivityRow => ({
  key: nextKey(),
  title: "",
  date,
  time: "",
  endTime: "",
  venue: "",
  image: "",
  featured: false,
});

export const eventToForm = (e: Event): EventForm => ({
  title: e.title,
  areaId: e.areaId,
  start: e.start,
  end: e.end,
  details: e.details,
  images: [...e.images],
  activities: e.activities.map((a) => ({
    key: nextKey(),
    title: a.title,
    date: a.date,
    time: a.time,
    endTime: a.endTime ?? "",
    venue: a.venue,
    image: a.image ?? "",
    featured: a.featured === true,
  })),
  partnerPlaceIds: [...e.partnerPlaceIds],
  sponsors: [...e.sponsors],
  bannerHidden: e.bannerHidden === true,
  bannerKeep: e.bannerKeep === true,
});

// The form as the shared check and the backend expect it. Rows keep their order, so an error
// like "activities.2.time" belongs to the third row.
export function formToInput(f: EventForm): EventInput {
  return {
    areaId: f.areaId,
    title: f.title.trim(),
    images: [...f.images],
    start: f.start,
    end: f.end,
    details: f.details.trim(),
    activities: f.activities.map((r) => {
      const a: Activity = { title: r.title.trim(), date: r.date, time: r.time, venue: r.venue.trim() };
      if (r.endTime) a.endTime = r.endTime;
      if (r.image) a.image = r.image;
      if (r.featured) a.featured = true;
      return a;
    }),
    partnerPlaceIds: [...f.partnerPlaceIds],
    sponsors: f.sponsors.map((s) => s.trim()).filter(Boolean),
    // only sent when on, like the shared check stores them
    ...(f.bannerHidden ? { bannerHidden: true } : {}),
    ...(f.bannerKeep ? { bannerKeep: true } : {}),
  };
}

/** Keys of the activity rows whose day is no longer inside start..end. Nothing is dropped. */
export function outOfRangeActivities(f: EventForm): string[] {
  if (!isDate(f.start) || !isDate(f.end) || f.end < f.start) return [];
  return f.activities.filter((a) => a.date < f.start || a.date > f.end).map((a) => a.key);
}
