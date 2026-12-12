import type { Event } from "../../../shared/events";
import { emptyEventForm, eventToForm, formToInput, newActivity, outOfRangeActivities } from "../eventForm";

const event: Event = {
  id: "bato-fiesta-ab12",
  areaId: "bato",
  title: "Bato Fiesta",
  images: ["https://cdn.example.com/a.jpg"],
  start: "2026-12-08",
  end: "2026-12-21",
  details: "Two weeks of fun.",
  activities: [
    { title: "Parade", date: "2026-12-12", time: "08:00", endTime: "11:00", venue: "Port", image: "https://cdn.example.com/p.jpg", featured: true },
    { title: "Night Market", date: "2026-12-20", time: "18:00", venue: "Plaza" },
    { title: "Closing", date: "2026-12-21", time: "19:00", endTime: "01:00", venue: "Plaza" },
  ],
  partnerPlaceIds: ["bato-2"],
  sponsors: ["Sponsor A"],
};

describe("event form", () => {
  it("an event survives the round trip through the form unchanged", () => {
    const { id: _id, ...input } = event;
    expect(formToInput(eventToForm(event))).toEqual(input);
  });

  it("the Home banner settings survive the round trip, and are left out while off", () => {
    const kept: Event = { ...event, bannerHidden: true, bannerKeep: true };
    const { id: _id, ...input } = kept;
    expect(formToInput(eventToForm(kept))).toEqual(input);
    expect(emptyEventForm()).toMatchObject({ bannerHidden: false, bannerKeep: false });
    const plain = formToInput(eventToForm(event));
    expect("bannerHidden" in plain || "bannerKeep" in plain).toBe(false);
  });

  it("each activity row has its own stable key", () => {
    const keys = eventToForm(event).activities.map((a) => a.key);
    expect(new Set(keys).size).toBe(3);
    expect(keys).not.toContain(newActivity("2026-12-12").key);
  });

  it("an empty form is blank, and a new activity starts on the given day", () => {
    expect(emptyEventForm()).toEqual({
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
    expect(newActivity("2026-12-12")).toMatchObject({ date: "2026-12-12", title: "", time: "", endTime: "", venue: "", image: "", featured: false });
  });

  it("shortening the event keeps every activity, and names the rows now outside it", () => {
    const form = { ...eventToForm(event), end: "2026-12-15" };
    expect(form.activities).toHaveLength(3);
    expect(outOfRangeActivities(form)).toEqual([form.activities[1].key, form.activities[2].key]);
    expect(formToInput(form).activities).toHaveLength(3);
  });

  it("nothing is out of range while the dates are unfinished", () => {
    expect(outOfRangeActivities({ ...eventToForm(event), end: "" })).toEqual([]);
  });

  it("blank optional activity fields are left out of the saved event", () => {
    const form = emptyEventForm();
    form.activities = [{ ...newActivity("2026-12-12"), title: " Mass ", time: "06:00", venue: "Church" }];
    expect(formToInput(form).activities).toEqual([{ title: "Mass", date: "2026-12-12", time: "06:00", venue: "Church" }]);
  });
});
