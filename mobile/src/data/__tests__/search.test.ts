import { areas, places } from "../mock";
import { SEARCH_LIMIT, searchIndex } from "../search";

test("empty or blank text matches nothing", () => {
  expect(searchIndex("  ", areas, places)).toEqual({ areas: [], places: [] });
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
  expect(searchIndex("zzz", areas, places)).toEqual({ areas: [], places: [] });
});
