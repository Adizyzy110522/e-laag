import { describe, expect, it } from "vitest";
import { eventDays, validateEvent } from "../events";

const base = { areaId: "bato", title: " Fiesta ", start: "2026-12-08", end: "2026-12-21" };
const act = (over: object = {}) => ({ title: "Parade", date: "2026-12-10", time: "15:00", venue: "Plaza", ...over });
const errorsOf = (input: unknown) => {
  const r = validateEvent(input);
  return r.ok ? {} : r.errors;
};

describe("validateEvent", () => {
  it("accepts any town when no town list is given, and checks it when one is", () => {
    expect(validateEvent({ ...base, areaId: "tabango" }).ok).toBe(true);
    expect(validateEvent({ ...base, areaId: "tabango" }, ["bato"])).toMatchObject({ ok: false, errors: { areaId: "Unknown town." } });
  });

  it("accepts a minimal event", () => {
    const r = validateEvent(base);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.event).toEqual({
      areaId: "bato",
      title: "Fiesta",
      images: [],
      start: "2026-12-08",
      end: "2026-12-21",
      details: "",
      activities: [],
      partnerPlaceIds: [],
      sponsors: [],
    });
  });

  it("rejects end before start", () => {
    expect(errorsOf({ ...base, end: "2026-12-01" }).end).toBeTruthy();
  });

  it("rejects unknown area, bad date shape, title over 80", () => {
    const r = validateEvent({ ...base, areaId: "manila", start: "12/08/2026", title: "x".repeat(81) }, ["bato"]);
    const e = r.ok ? ({} as Record<string, string>) : r.errors;
    expect(e.areaId).toBe("Unknown town.");
    expect(e.start).toBeTruthy();
    expect(e.title).toBeTruthy();
  });

  it("rejects a date that doesn't exist", () => {
    expect(errorsOf({ ...base, start: "2026-02-30" }).start).toBeTruthy();
  });

  it("activity outside the event days", () => {
    expect(errorsOf({ ...base, activities: [act({ date: "2026-12-25" })] })["activities.0.date"]).toBe(
      "This day is no longer part of the event.",
    );
  });

  it("endTime equal to time is rejected, earlier is allowed", () => {
    expect(errorsOf({ ...base, activities: [act({ time: "18:00", endTime: "18:00" })] })["activities.0.endTime"]).toBeTruthy();
    const r = validateEvent({ ...base, activities: [act({ time: "18:00", endTime: "02:00" })] });
    expect(r.ok).toBe(true);
  });

  it("rejects a bad time", () => {
    expect(errorsOf({ ...base, activities: [act({ time: "25:00" })] })["activities.0.time"]).toBeTruthy();
  });

  it("two featured activities on one day", () => {
    const e = errorsOf({ ...base, activities: [act({ featured: true }), act({ title: "Mass", featured: true })] });
    expect(e["activities.1.featured"]).toBeTruthy();
  });

  it("allows one featured activity per day", () => {
    const r = validateEvent({
      ...base,
      activities: [act({ featured: true }), act({ date: "2026-12-11", featured: true })],
    });
    expect(r.ok).toBe(true);
  });

  it("duplicate partner id", () => {
    expect(errorsOf({ ...base, partnerPlaceIds: ["bato-1", "bato-1"] }).partnerPlaceIds).toBeTruthy();
  });

  it("caps", () => {
    const e = errorsOf({
      ...base,
      images: Array.from({ length: 13 }, (_, i) => `https://x/${i}.jpg`),
      activities: Array.from({ length: 51 }, (_, i) => act({ title: `A${i}` })),
      partnerPlaceIds: Array.from({ length: 31 }, (_, i) => `p-${i}`),
      sponsors: Array.from({ length: 31 }, (_, i) => `S${i}`),
    });
    expect(e.images).toBeTruthy();
    expect(e.activities).toBeTruthy();
    expect(e.partnerPlaceIds).toBeTruthy();
    expect(e.sponsors).toBeTruthy();
  });

  it("cleans activities: trims, drops absent optional fields and blank sponsors", () => {
    const r = validateEvent({
      ...base,
      activities: [act({ title: " Parade ", featured: false })],
      sponsors: [" Globe ", "  "],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.event.activities).toEqual([{ title: "Parade", date: "2026-12-10", time: "15:00", venue: "Plaza" }]);
    expect(r.event.sponsors).toEqual(["Globe"]);
  });

  it("rejects something that isn't an event", () => {
    expect(validateEvent(null).ok).toBe(false);
  });
});

describe("eventDays", () => {
  it("lists every day, both ends included, across a year change", () => {
    expect(eventDays("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});

// Dev's Home banner settings: optional, only ever stored when on
describe("validateEvent banner settings", () => {
  const ok = (input: unknown) => {
    const r = validateEvent(input);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    return r.event;
  };
  it("keeps a setting that's on", () => {
    expect(ok({ ...base, bannerHidden: true }).bannerHidden).toBe(true);
    expect(ok({ ...base, bannerKeep: true }).bannerKeep).toBe(true);
  });
  it("leaves out a setting that's off or missing, so older events stay exactly as they were", () => {
    const e = ok({ ...base, bannerHidden: false });
    expect("bannerHidden" in e).toBe(false);
    expect("bannerKeep" in e).toBe(false);
  });
  it("refuses anything that isn't on or off", () => {
    expect(errorsOf({ ...base, bannerHidden: "yes" })).toEqual({ bannerHidden: "Must be on or off." });
    expect(errorsOf({ ...base, bannerKeep: 1 })).toEqual({ bannerKeep: "Must be on or off." });
  });
});
