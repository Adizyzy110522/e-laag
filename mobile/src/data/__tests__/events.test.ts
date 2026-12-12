import type { Activity, Event } from "../../../../shared/events";
import { validateEvent } from "../../../../shared/events";
import {
  allEvents,
  areaEventLabel,
  areaEvents,
  cardLabel,
  cardWhen,
  dateKey,
  homeEvents,
  dayActivities,
  eventHasEnded,
  eventsToday,
  eventWhen,
  isActivityNow,
  monthsOf,
  startingDay,
  timeText,
} from "../events";
import { events, places } from "../mock";

const ev = (over: Partial<Event>): Event => ({
  id: "e",
  areaId: "bato",
  title: "T",
  images: [],
  start: "2026-12-10",
  end: "2026-12-20",
  details: "",
  activities: [],
  partnerPlaceIds: [],
  sponsors: [],
  ...over,
});
const act = (over: Partial<Activity>): Activity => ({ title: "A", date: "2026-12-12", time: "15:00", venue: "Plaza", ...over });
// a local date and time (not UTC)
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

test("dateKey uses the local date, zero-padded", () => {
  expect(dateKey(at(2026, 1, 5, 0))).toBe("2026-01-05"); // local midnight
  expect(dateKey(at(2026, 12, 31, 23))).toBe("2026-12-31");
});

test("eventsToday includes the first and last day, excludes the days around", () => {
  const e = ev({});
  expect(eventsToday([e], at(2026, 12, 10, 0))).toEqual([e]);
  expect(eventsToday([e], at(2026, 12, 20, 23))).toEqual([e]);
  expect(eventsToday([e], at(2026, 12, 9, 23))).toEqual([]);
  expect(eventsToday([e], at(2026, 12, 21, 0))).toEqual([]);
});

test("eventsToday keeps input order and handles a one-day event", () => {
  const a = ev({ id: "a" });
  const b = ev({ id: "b", start: "2026-12-15", end: "2026-12-15" });
  expect(eventsToday([a, b], at(2026, 12, 15)).map((x) => x.id)).toEqual(["a", "b"]);
});

test("homeEvents shows today's events when any are on, even with some coming up", () => {
  const on = ev({ id: "on" });
  const soon = ev({ id: "soon", start: "2026-12-14", end: "2026-12-15" });
  expect(homeEvents([soon, on], at(2026, 12, 12)).map((x) => x.id)).toEqual(["on"]);
});

test("homeEvents falls back to events starting within 30 days, soonest first", () => {
  const later = ev({ id: "later", start: "2027-01-05", end: "2027-01-14" });
  const sooner = ev({ id: "sooner", start: "2026-12-20", end: "2026-12-20" });
  const tooFar = ev({ id: "far", start: "2027-01-12", end: "2027-01-13" }); // 31 days on
  const ended = ev({ id: "ended", start: "2026-11-01", end: "2026-11-02" });
  const now = at(2026, 12, 12);
  expect(homeEvents([later, tooFar, ended, sooner], now).map((x) => x.id)).toEqual(["sooner", "later"]);
  expect(homeEvents([ev({ id: "edge", start: "2027-01-11", end: "2027-01-11" })], now).map((x) => x.id)).toEqual(["edge"]); // day 30
  expect(homeEvents([tooFar, ended], now)).toEqual([]);
});

test("cardLabel and cardWhen: on today vs coming up", () => {
  const now = at(2026, 12, 12);
  const on = ev({ end: "2026-12-14" });
  const soon = ev({ start: "2027-01-05", end: "2027-01-14" });
  expect(cardLabel(on, now)).toBe("Happening today");
  expect(cardWhen(on, now)).toBe("Until Dec 14");
  expect(cardLabel(soon, now)).toBe("Coming up · Jan 5");
  expect(cardWhen(soon, now)).toBe("Jan 5 – Jan 14");
});

test("areaEvents: the area's events that haven't ended, on-now first, then by start", () => {
  const now = at(2026, 12, 12);
  const later = ev({ id: "later", start: "2027-03-01", end: "2027-03-02" }); // no 30-day limit here
  const soon = ev({ id: "soon", start: "2026-12-20", end: "2026-12-21" });
  const on = ev({ id: "on" });
  const ended = ev({ id: "ended", start: "2026-11-01", end: "2026-11-02" });
  const elsewhere = ev({ id: "elsewhere", areaId: "matalom" });
  expect(areaEvents([later, ended, soon, elsewhere, on], "bato", now).map((x) => x.id)).toEqual(["on", "soon", "later"]);
});

test("areaEventLabel: on now vs coming up", () => {
  const now = at(2026, 12, 12);
  expect(areaEventLabel(ev({ end: "2026-12-14" }), now)).toBe("On now · Until Dec 14");
  expect(areaEventLabel(ev({ start: "2027-01-05", end: "2027-01-14" }), now)).toBe("Coming up · Jan 5 – Jan 14");
  expect(areaEventLabel(ev({ start: "2027-01-05", end: "2027-01-05" }), now)).toBe("Coming up · Jan 5");
});

describe("allEvents", () => {
  const now = at(2026, 12, 12);
  const onA = ev({ id: "onA", areaId: "bato" });
  const onB = ev({ id: "onB", areaId: "matalom", start: "2026-12-12", end: "2026-12-12" });
  const later = ev({ id: "later", start: "2027-03-01", end: "2027-03-02" });
  const soon = ev({ id: "soon", start: "2026-12-20", end: "2026-12-21" });
  const ended = ev({ id: "ended", start: "2026-11-01", end: "2026-11-02" });
  const ids = (xs: Event[]) => xs.map((x) => x.id);

  test("groups on now and coming up (by start), dropping ended events", () => {
    const r = allEvents([later, ended, onA, soon, onB], undefined, now);
    expect(r.first).toBeNull();
    expect(ids(r.onNow)).toEqual(["onA", "onB"]);
    expect(ids(r.comingUp)).toEqual(["soon", "later"]);
  });

  test("the pinned event comes first and isn't repeated in its group", () => {
    const r = allEvents([later, onA, soon, onB], "soon", now);
    expect(r.first?.id).toBe("soon");
    expect(ids(r.comingUp)).toEqual(["later"]);
    expect(ids(r.onNow)).toEqual(["onA", "onB"]);
  });

  test("a pinned event that's gone or ended is skipped", () => {
    expect(allEvents([onA], "missing", now).first).toBeNull();
    const r = allEvents([onA, ended], "ended", now);
    expect(r.first).toBeNull();
    expect(ids(r.onNow)).toEqual(["onA"]);
  });
});

test("eventWhen", () => {
  expect(eventWhen(ev({ end: "2027-01-20" }), at(2026, 12, 15))).toBe("Until Jan 20");
  expect(eventWhen(ev({ end: "2027-03-05" }), at(2026, 12, 15))).toBe("Until Mar 5");
  expect(eventWhen(ev({}), at(2026, 12, 20))).toBe("Ends today");
});

test("eventHasEnded only after the last day is over", () => {
  expect(eventHasEnded(ev({}), at(2026, 12, 20, 23))).toBe(false);
  expect(eventHasEnded(ev({}), at(2026, 12, 21, 0))).toBe(true);
  expect(eventHasEnded(ev({}), at(2026, 12, 1))).toBe(false);
});

test("startingDay is today during the event, else the nearest end of it", () => {
  expect(startingDay(ev({}), at(2026, 12, 14))).toBe("2026-12-14");
  expect(startingDay(ev({}), at(2026, 12, 1))).toBe("2026-12-10");
  expect(startingDay(ev({}), at(2027, 1, 5))).toBe("2026-12-20");
});

test("just after midnight, a night activity still running keeps its night in view", () => {
  const e = ev({ start: "2026-12-10", end: "2026-12-12", activities: [act({ date: "2026-12-12", time: "18:00", endTime: "02:00" })] });
  // 01:00 on the 13th: the last night's activity still runs, so the event isn't over yet.
  expect(startingDay(e, at(2026, 12, 13, 1, 0))).toBe("2026-12-12");
  expect(eventHasEnded(e, at(2026, 12, 13, 1, 0))).toBe(false);
  // 03:00: it's over.
  expect(startingDay(e, at(2026, 12, 13, 3, 0))).toBe("2026-12-12");
  expect(eventHasEnded(e, at(2026, 12, 13, 3, 0))).toBe(true);
  // Mid-event, 01:00 on the 11th opens on the 10th while the 10th's night runs.
  const mid = ev({ start: "2026-12-10", end: "2026-12-12", activities: [act({ date: "2026-12-10", time: "18:00", endTime: "02:00" })] });
  expect(startingDay(mid, at(2026, 12, 11, 1, 0))).toBe("2026-12-10");
  expect(startingDay(mid, at(2026, 12, 11, 3, 0))).toBe("2026-12-11");
});

test("monthsOf gives Sunday-first weeks for every month the event touches", () => {
  const months = monthsOf("2026-12-30", "2027-01-02");
  expect(months.map((m) => [m.year, m.month])).toEqual([
    [2026, 12],
    [2027, 1],
  ]);
  // 1 Dec 2026 is a Tuesday: Sunday and Monday of the first week are blank.
  expect(months[0].weeks[0]).toEqual([null, null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
  expect(months[0].weeks.flat().filter(Boolean)).toHaveLength(31);
  expect(months[0].weeks.every((w) => w.length === 7)).toBe(true);
  expect(monthsOf("2026-12-08", "2026-12-21")).toHaveLength(1);
});

test("dayActivities: the featured one is the main, the rest sorted by time", () => {
  const e = ev({
    activities: [
      act({ title: "Late", time: "20:00" }),
      act({ title: "Main", time: "18:00", featured: true }),
      act({ title: "Early", time: "07:00" }),
      act({ title: "Other day", date: "2026-12-13" }),
    ],
  });
  const day = dayActivities(e, "2026-12-12");
  expect(day.main?.title).toBe("Main");
  expect(day.rest.map((a) => a.title)).toEqual(["Early", "Late"]);
});

test("dayActivities: without a featured one, the earliest is the main", () => {
  const e = ev({ activities: [act({ title: "B", time: "09:00" }), act({ title: "A", time: "06:00" })] });
  const day = dayActivities(e, "2026-12-12");
  expect(day.main?.title).toBe("A");
  expect(day.rest.map((a) => a.title)).toEqual(["B"]);
  expect(dayActivities(e, "2026-12-15")).toEqual({ main: undefined, rest: [] });
});

test("isActivityNow: without an end time it counts as on for an hour", () => {
  const a = act({ time: "15:00" });
  expect(isActivityNow(a, at(2026, 12, 12, 14, 59))).toBe(false);
  expect(isActivityNow(a, at(2026, 12, 12, 15, 30))).toBe(true);
  expect(isActivityNow(a, at(2026, 12, 12, 16, 1))).toBe(false);
  expect(isActivityNow(a, at(2026, 12, 13, 15, 30))).toBe(false);
});

test("isActivityNow: an activity running past midnight is on until its end the next morning", () => {
  const a = act({ time: "18:00", endTime: "02:00" });
  expect(isActivityNow(a, at(2026, 12, 12, 17, 59))).toBe(false);
  expect(isActivityNow(a, at(2026, 12, 12, 23, 0))).toBe(true);
  expect(isActivityNow(a, at(2026, 12, 13, 1, 0))).toBe(true);
  expect(isActivityNow(a, at(2026, 12, 13, 3, 0))).toBe(false);
});

test("isActivityNow: with a same-day end time", () => {
  const a = act({ time: "08:00", endTime: "11:00" });
  expect(isActivityNow(a, at(2026, 12, 12, 10, 59))).toBe(true);
  expect(isActivityNow(a, at(2026, 12, 12, 11, 0))).toBe(false);
});

test("timeText", () => {
  expect(timeText(act({ time: "15:00" }))).toBe("3:00 PM");
  expect(timeText(act({ time: "18:00", endTime: "02:00" }))).toBe("6:00 PM – 2:00 AM");
});

test("sample events: valid, some on today, one past, one future, partners are real places", () => {
  const now = new Date();
  for (const e of events) {
    const { id: _id, ...rest } = e;
    expect(validateEvent(rest).ok).toBe(true);
    for (const p of e.partnerPlaceIds) expect(places.some((x) => x.id === p)).toBe(true);
  }
  expect(eventsToday(events, now).length).toBeGreaterThanOrEqual(2);
  expect(events.some((e) => e.end < dateKey(now))).toBe(true);
  expect(events.some((e) => e.start > dateKey(now))).toBe(true);
});
