import { ORIGINAL_TOWNS, type Town } from "../../../../shared/towns";
import { shownAreas, townName, townPhotos, visibleItems } from "../towns";

const P = (id: string, areaId: string, images: string[] = []) => ({ id, areaId, images });
const towns: Town[] = [
  { id: "bato", name: "Bato", shown: true, logo: "https://x/b.png", cover: "https://x/bato.jpg" },
  { id: "matalom", name: "Matalom", shown: false, cover: "https://x/m.jpg" },
  { id: "tabango", name: "Tabango", shown: true },
  { id: "hilongos", name: "Hilongos", shown: true },
];

describe("shownAreas", () => {
  it("lists shown towns in order, with the cover, else a place photo, else nothing", () => {
    const places = [P("h1", "hilongos", []), P("h2", "hilongos", ["https://x/h2.jpg"]), P("t1", "tabango", ["https://x/t1.jpg", "https://x/t1b.jpg"])];
    expect(shownAreas(towns, places)).toEqual([
      { id: "bato", name: "Bato", image: "https://x/bato.jpg", logo: "https://x/b.png" },
      { id: "tabango", name: "Tabango", image: "https://x/t1.jpg" },
      { id: "hilongos", name: "Hilongos", image: "https://x/h2.jpg" },
    ]);
    expect(shownAreas([{ id: "bato", name: "Bato", shown: true }], [])).toEqual([{ id: "bato", name: "Bato", image: "" }]);
  });
});

describe("visibleItems", () => {
  it("keeps only things in shown towns", () => {
    const items = [P("a", "bato"), P("b", "matalom"), P("c", "tacloban"), P("d", "tabango")];
    expect(visibleItems(items, towns).map((x) => x.id)).toEqual(["a", "d"]);
  });
});

describe("townName", () => {
  it("names any listed town, hidden ones too, and is blank for an unknown one", () => {
    expect(townName(towns, "matalom")).toBe("Matalom");
    expect(townName(towns, "tacloban")).toBe("");
    expect(townName(ORIGINAL_TOWNS, "bato")).toBe("Bato");
  });
});

describe("townPhotos", () => {
  it("lists every town's logo and cover for saving offline", () => {
    expect(townPhotos(towns)).toEqual(["https://x/b.png", "https://x/bato.jpg", "https://x/m.jpg"]);
  });
});
