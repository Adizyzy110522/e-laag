import { describe, expect, it } from "vitest";
import type { Event } from "../events";
import { dateKey, eventHasEnded, homeEvents } from "../eventTime";

const ev = (id: string, start: string, end: string, extra: Partial<Event> = {}): Event => ({
  id,
  areaId: "bato",
  title: id,
  images: [],
  start,
  end,
  details: "",
  activities: [],
  partnerPlaceIds: [],
  sponsors: [],
  ...extra,
});

// Noon on 12 Dec 2026, phone time.
const NOON = new Date(2026, 11, 12, 12, 0);

describe("homeEvents (E-Laag's Home banner, shared with Dev)", () => {
  it("lists today's, then upcoming by start, then ended ones Dev kept, latest ended first", () => {
    const list = homeEvents(
      [
        ev("later", "2026-12-26", "2026-12-28"),
        ev("kept-old", "2026-11-01", "2026-11-02", { bannerKeep: true }),
        ev("now", "2026-12-08", "2026-12-21"),
        ev("soon", "2026-12-14", "2026-12-14"),
        ev("gone", "2026-11-20", "2026-11-22"),
        ev("kept-new", "2026-12-01", "2026-12-05", { bannerKeep: true }),
      ],
      NOON,
    );
    expect(list.map((e) => e.id)).toEqual(["now", "soon", "later", "kept-new", "kept-old"]);
  });

  it("leaves out events Dev hid from the banner, kept or not", () => {
    const list = homeEvents(
      [ev("now", "2026-12-08", "2026-12-21", { bannerHidden: true }), ev("kept", "2026-12-01", "2026-12-05", { bannerKeep: true, bannerHidden: true })],
      NOON,
    );
    expect(list).toEqual([]);
  });

  it("keeps an event on just after midnight while last night's activity still runs", () => {
    const night = ev("night", "2026-12-10", "2026-12-11", {
      activities: [{ title: "Disco", date: "2026-12-11", time: "21:00", endTime: "02:00", venue: "Plaza" }],
    });
    const earlyMorning = new Date(2026, 11, 12, 1, 0);
    expect(eventHasEnded(night, earlyMorning)).toBe(false);
    expect(homeEvents([night], earlyMorning).map((e) => e.id)).toEqual(["night"]);
    expect(eventHasEnded(night, new Date(2026, 11, 12, 3, 0))).toBe(true);
  });

  it("dates use the phone's own calendar", () => {
    expect(dateKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});
