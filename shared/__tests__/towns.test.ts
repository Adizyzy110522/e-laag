import { describe, expect, it } from "vitest";
import { legacyBadges, ORIGINAL_TOWNS, TOWN_CATALOGUE, townSlug, validateTowns, type Town } from "../towns";

const PHOTO = "A photo hasn't uploaded yet. Please try saving again.";
const tabango: Town = { id: "tabango", name: "Tabango", shown: false };
const errorOf = (v: unknown) => {
  const r = validateTowns(v);
  return r.ok ? null : r.errors.towns;
};

describe("TOWN_CATALOGUE", () => {
  it("has every town in Leyte and Southern Leyte, once each", () => {
    expect(TOWN_CATALOGUE).toHaveLength(62);
    expect(new Set(TOWN_CATALOGUE.map((t) => t.id)).size).toBe(62);
    expect(TOWN_CATALOGUE).toContainEqual({ id: "matalom", name: "Matalom", province: "Leyte" });
    expect(TOWN_CATALOGUE.some((t) => t.province === "Southern Leyte")).toBe(true);
  });
});

describe("townSlug", () => {
  it("makes a lowercase id from a town name", () => {
    expect(townSlug("San Isidro")).toBe("san-isidro");
    expect(townSlug("Hilongos")).toBe("hilongos");
    expect(townSlug("Matag-Ob")).toBe("matag-ob");
  });
});

describe("ORIGINAL_TOWNS", () => {
  it("is the three first towns, shown, in their order", () => {
    expect(ORIGINAL_TOWNS).toEqual([
      { id: "matalom", name: "Matalom", shown: true },
      { id: "bato", name: "Bato", shown: true },
      { id: "hilongos", name: "Hilongos", shown: true },
    ]);
  });
});

describe("validateTowns", () => {
  it("accepts a good list and keeps its order", () => {
    const list = [tabango, ...ORIGINAL_TOWNS];
    expect(validateTowns(list)).toEqual({ ok: true, towns: list });
  });

  it("refuses a town that isn't in the catalogue, or has the wrong name", () => {
    expect(errorOf([{ id: "cebu", name: "Cebu", shown: true }])).toBeTruthy();
    expect(errorOf([{ id: "bato", name: "Bato City", shown: true }])).toBeTruthy();
  });

  it("refuses a town listed twice", () => {
    expect(errorOf([...ORIGINAL_TOWNS, ORIGINAL_TOWNS[0]])).toBeTruthy();
  });

  it("refuses a shown value that isn't true or false", () => {
    expect(errorOf([{ id: "bato", name: "Bato", shown: "yes" }])).toBeTruthy();
  });

  it("refuses a logo or cover still on the phone", () => {
    expect(errorOf([{ ...ORIGINAL_TOWNS[0], logo: "file:///logo.png" }])).toBe(PHOTO);
    expect(errorOf([{ ...ORIGINAL_TOWNS[0], cover: "file:///cover.jpg" }])).toBe(PHOTO);
  });

  it("refuses an empty list or something that isn't a list", () => {
    expect(errorOf([])).toBeTruthy();
    expect(errorOf({})).toBeTruthy();
    expect(errorOf([null])).toBeTruthy();
  });

  it("drops blank logos and covers, and keeps real ones", () => {
    const r = validateTowns([{ ...ORIGINAL_TOWNS[0], logo: "", cover: "https://x/c.jpg" }]);
    expect(r).toEqual({ ok: true, towns: [{ ...ORIGINAL_TOWNS[0], cover: "https://x/c.jpg" }] });
  });
});

describe("legacyBadges", () => {
  it("lists only the three first towns, in list order, for older E-Laag apps", () => {
    const list: Town[] = [
      { id: "tabango", name: "Tabango", shown: true, logo: "https://x/t.png" },
      { id: "bato", name: "Bato", shown: false, logo: "https://x/b.png", cover: "https://x/c.jpg" },
      ORIGINAL_TOWNS[0],
      ORIGINAL_TOWNS[2],
    ];
    expect(legacyBadges(list)).toEqual([
      { areaId: "bato", shown: false, logo: "https://x/b.png" },
      { areaId: "matalom", shown: true },
      { areaId: "hilongos", shown: true },
    ]);
  });
});
