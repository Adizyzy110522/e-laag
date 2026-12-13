import { places } from "../mock";
import { ORIGINAL_TOWNS } from "../../../../shared/towns";

// The sample places sit in the three first towns.
const areas = ORIGINAL_TOWNS.map((t) => ({ id: t.id, name: t.name, image: "" }));
import { SEARCH_LIMIT, searchIndex } from "../search";
import type { Event } from "../../../../shared/events";

const now = new Date(2026, 11, 13, 9, 0);
const sinulog: Event = {
  id: "e1",
  areaId: "bato",
  title: "Bato Sinulog",
  images: [],
  start: "2027-01-25",
  end: "2027-01-30",
  details: "",
  activities: [{ title: "Street Dancing", date: "2027-01-25", time: "8:00 AM", venue: "Plaza" }],
  partnerPlaceIds: [],
  sponsors: [],
};

test("empty or blank text matches nothing", () => {
  expect(searchIndex("  ", areas, places)).toEqual({ areas: [], events: [], places: [] });
});

test("area name matches the area and its places", () => {
  const r = searchIndex("matalom", areas, places);
  expect(r.areas.map((a) => a.name)).toEqual(["Matalom"]);
  expect(r.places.length).toBeGreaterThan(0);
  expect(r.places.every((p) => p.areaId === "matalom")).toBe(true);
});

test("type matches across areas", () => {
  const r = searchIndex("RESORT", areas, places);
  expect(r.places.length).toBeGreaterThan(0);
  expect(r.places.every((p) => p.category === "Resort")).toBe(true);
  expect(new Set(r.places.map((p) => p.areaId)).size).toBeGreaterThan(1);
  expect(r.areas).toEqual([]);
});

test("caps places at 20", () => {
  expect(SEARCH_LIMIT).toBe(20);
  expect(searchIndex("sample", areas, places).places).toHaveLength(20);
});

test("no match", () => {
  expect(searchIndex("zzz", areas, places)).toEqual({ areas: [], events: [], places: [] });
});

test("finds events by title, town name and activity title", () => {
  for (const q of ["sinulog", "BATO", "dancing"]) {
    expect(searchIndex(q, areas, places, [sinulog], now).events.map((e) => e.id)).toEqual(["e1"]);
  }
});

test("leaves out events that have ended", () => {
  const over = { ...sinulog, start: "2026-12-01", end: "2026-12-05" };
  expect(searchIndex("sinulog", areas, places, [over], now).events).toEqual([]);
});
