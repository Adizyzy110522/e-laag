import { describe, expect, it } from "vitest";
import { resolveBadges, validateBadges } from "../badges";

const LOGO = "https://api.test/v1/photos/1700000000000-abcdefgh.png";
const all = [
  { areaId: "hilongos", shown: true, logo: LOGO },
  { areaId: "matalom", shown: false },
  { areaId: "bato", shown: true },
];

describe("validateBadges", () => {
  it("accepts every town once, keeping the order", () => {
    const r = validateBadges(all);
    expect(r).toEqual({ ok: true, badges: all });
  });

  it("drops an empty logo instead of keeping a blank picture", () => {
    const r = validateBadges([{ areaId: "hilongos", shown: true, logo: "" }, all[1], all[2]]);
    expect(r.ok && r.badges[0]).toEqual({ areaId: "hilongos", shown: true });
  });

  it("refuses a list that isn't one", () => {
    expect(validateBadges({})).toEqual({ ok: false, errors: { badges: expect.any(String) } });
  });

  it("refuses a missing, repeated or unknown town", () => {
    expect(validateBadges(all.slice(0, 2)).ok).toBe(false);
    expect(validateBadges([...all, all[0]]).ok).toBe(false);
    expect(validateBadges([...all.slice(0, 2), { areaId: "tacloban", shown: true }]).ok).toBe(false);
  });

  it("refuses a shown that isn't true or false, and a logo that isn't online", () => {
    expect(validateBadges([{ ...all[0], shown: "yes" }, all[1], all[2]]).ok).toBe(false);
    expect(validateBadges([{ ...all[0], logo: "file:///phone/logo.png" }, all[1], all[2]]).ok).toBe(false);
  });
});

describe("resolveBadges", () => {
  it("gives every town, shown, in the usual order when nothing is saved", () => {
    expect(resolveBadges([])).toEqual([
      { areaId: "matalom", shown: true },
      { areaId: "bato", shown: true },
      { areaId: "hilongos", shown: true },
    ]);
  });

  it("keeps the saved order and adds any town without a badge at the end", () => {
    expect(resolveBadges([all[0], all[1]])).toEqual([all[0], all[1], { areaId: "bato", shown: true }]);
  });

  it("leaves out saved badges for towns that no longer exist", () => {
    expect(resolveBadges([{ areaId: "gone", shown: true }, ...all])).toEqual(all);
  });
});
