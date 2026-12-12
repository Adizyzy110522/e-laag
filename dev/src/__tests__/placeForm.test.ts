import { places as samples } from "../../../mobile/src/data/mock";
import { validatePlace, type Place } from "../../../shared/places";
import { emptyForm, formErrors, fromForm, todayLabel, toForm } from "../placeForm";

const all = samples as Place[];

describe("placeForm", () => {
  it("every sample place survives a trip through the form", () => {
    for (const p of all) {
      const r = validatePlace(fromForm(toForm(p)));
      expect(r.ok).toBe(true);
      if (r.ok) {
        const { id: _id, ...want } = p;
        expect(r.place).toEqual(want);
      }
    }
  });

  it("sends the editor's photos, never an id", () => {
    const out = fromForm({ ...toForm(all[0]), images: ["file:///a.jpg"] }) as Record<string, unknown>;
    expect(out.images).toEqual(["file:///a.jpg"]);
    expect(out).not.toHaveProperty("id");
  });

  it("a malformed pin is a field error, not a crash", () => {
    const base = toForm(all[0]);
    for (const bad of ["10,35", "", "abc"]) {
      expect(formErrors({ ...base, lat: bad })).toHaveProperty(["location.lat"]);
    }
    expect(formErrors(base)).toEqual({});
  });

  it("an empty form lists every required field", () => {
    const e = formErrors(emptyForm());
    for (const k of ["name", "category", "areaId", "location.address", "location.lat"]) expect(e).toHaveProperty([k]);
  });

  it("todayLabel writes dates like the sample data", () => {
    expect(todayLabel(new Date(2026, 11, 11))).toBe("December 11, 2026");
    expect(todayLabel(new Date(2027, 0, 5))).toBe("January 5, 2027");
  });
});
