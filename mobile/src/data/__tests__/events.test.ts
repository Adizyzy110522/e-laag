import { dateKey, eventHref, eventsToday, eventWhen, type LocalEvent } from "../events";
import { events } from "../mock";

const ev = (over: Partial<LocalEvent>): LocalEvent => ({
  id: "e",
  title: "T",
  image: "x",
  start: "2026-12-10",
  end: "2026-12-20",
  areaId: "bato",
  ...over,
});
// a local date and hour (not UTC)
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);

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

test("eventHref prefers the place, else the area", () => {
  expect(eventHref(ev({ placeId: "bato-2" }))).toBe("/place/bato-2");
  expect(eventHref(ev({}))).toBe("/area/bato");
});

test("eventWhen", () => {
  expect(eventWhen(ev({ end: "2027-01-20" }), at(2026, 12, 15))).toBe("Until Jan 20");
  expect(eventWhen(ev({ end: "2027-03-05" }), at(2026, 12, 15))).toBe("Until Mar 5");
  expect(eventWhen(ev({}), at(2026, 12, 20))).toBe("Ends today");
});

test("sample events: some on today, one past, one future", () => {
  const now = new Date();
  expect(eventsToday(events, now).length).toBeGreaterThanOrEqual(2);
  expect(events.some((e) => e.end < dateKey(now))).toBe(true);
  expect(events.some((e) => e.start > dateKey(now))).toBe(true);
});
