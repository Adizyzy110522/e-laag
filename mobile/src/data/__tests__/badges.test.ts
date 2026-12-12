import { badgeAreas } from "../badges";
import type { Area } from "../mock";

const area = (id: string, name: string): Area => ({ id, name, image: `https://picsum.photos/${id}` });
const areas = [area("matalom", "Matalom"), area("bato", "Bato"), area("hilongos", "Hilongos")];

describe("badgeAreas", () => {
  it("shows every area as it is when no badges are saved", () => {
    expect(badgeAreas(areas, [])).toEqual(areas);
  });

  it("follows the saved order, leaves hidden towns out and adds logos", () => {
    const out = badgeAreas(areas, [
      { areaId: "hilongos", shown: true, logo: "https://x/h.png" },
      { areaId: "matalom", shown: false },
      { areaId: "bato", shown: true },
    ]);
    expect(out.map((a) => a.id)).toEqual(["hilongos", "bato"]);
    expect(out[0].logo).toBe("https://x/h.png");
    expect(out[1].logo).toBeUndefined();
  });

  it("skips a badge for a town this app doesn't know, and keeps unmentioned areas at the end", () => {
    const out = badgeAreas(areas, [
      { areaId: "tacloban", shown: true },
      { areaId: "bato", shown: true },
    ]);
    expect(out.map((a) => a.id)).toEqual(["bato", "matalom", "hilongos"]);
  });

  it("gives nothing when every town is hidden", () => {
    expect(badgeAreas(areas, areas.map((a) => ({ areaId: a.id, shown: false })))).toEqual([]);
  });
});
