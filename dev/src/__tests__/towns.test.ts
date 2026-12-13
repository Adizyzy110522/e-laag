import { areaForTown, townAt, type Town } from "../map/towns";
import { addressFor, streetFrom } from "../map/street";

// Test-only: read the same town borders the app copies in at install time.
const towns = require("../../../mobile/assets/map/region8-towns.json") as Town[];

describe("town under the pin", () => {
  it("finds the town a point is in", () => {
    expect(townAt(124.7882, 10.3291, towns)).toBe("Bato");
    expect(townAt(124.7615, 10.1917, towns)).toBe("Matalom");
    expect(townAt(124.9507, 10.6739, towns)).toBe("Abuyog");
  });

  it("is null at sea", () => {
    expect(townAt(124.5, 10.3, towns)).toBeNull();
  });

  it("maps a town to one of E-Laag's towns, hidden ones included, or null", () => {
    const listed = [
      { id: "bato", name: "Bato", shown: true },
      { id: "hilongos", name: "Hilongos", shown: true },
      { id: "tabango", name: "Tabango", shown: false },
    ];
    expect(areaForTown("Bato", listed)).toBe("bato");
    expect(areaForTown("hilongos", listed)).toBe("hilongos");
    expect(areaForTown("Tabango", listed)).toBe("tabango");
    expect(areaForTown("Tabango", listed.slice(0, 2))).toBeNull();
    expect(areaForTown("Abuyog", listed)).toBeNull();
    expect(areaForTown(null, listed)).toBeNull();
  });
});

const road = (name: string | undefined, kind: string) => ({ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [0, 0] }, properties: { name, kind } });

describe("street under the pin", () => {
  it("prefers a named major road and skips unnamed ones", () => {
    expect(streetFrom([road(undefined, "major_road"), road("Burgos Street", "minor_road"), road("Maharlika Highway", "highway")])).toBe("Maharlika Highway");
    expect(streetFrom([road("", "major_road"), road("Burgos Street", "minor_road")])).toBe("Burgos Street");
    expect(streetFrom([road(undefined, "path")])).toBeNull();
  });

  it("builds an address from what it found", () => {
    expect(addressFor("Rizal Street", "Bato")).toBe("Rizal Street, Bato");
    expect(addressFor(null, "Bato")).toBe("Bato");
    expect(addressFor(null, null)).toBe("");
  });
});
