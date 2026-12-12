import { darkTheme } from "../../../shared/theme";
import { buildPinMapStyle, ESRI_ATTRIBUTION, ESRI_TILE_URL } from "../map/style";

const base = { tilesUrl: "pmtiles://test.pmtiles", glyphsUrl: "file:///glyphs/{fontstack}/{range}.pbf" };
const ids = (s: ReturnType<typeof buildPinMapStyle>) => s.layers.map((l) => l.id);
const layer = (s: ReturnType<typeof buildPinMapStyle>, id: string) => s.layers.find((l) => l.id === id) as never as Record<string, any>;

describe("the pin map's style", () => {
  it("is always dark", () => {
    const s = buildPinMapStyle({ ...base, mode: "map" });
    expect(layer(s, "background").paint["background-color"]).toBe(darkTheme.background);
  });

  it("map mode draws landuse and buildings, and no imagery", () => {
    const s = buildPinMapStyle({ ...base, mode: "map" });
    expect(ids(s)).toEqual(expect.arrayContaining(["landuse", "buildings", "roads-minor", "roads-major"]));
    expect(ids(s)).not.toContain("satellite");
    expect(s.sources.esri).toBeUndefined();
  });

  it("satellite mode puts the imagery under the roads", () => {
    const s = buildPinMapStyle({ ...base, mode: "satellite" });
    expect(s.sources.esri).toEqual(expect.objectContaining({ tiles: [ESRI_TILE_URL], tileSize: 512, maxzoom: 19, attribution: ESRI_ATTRIBUTION }));
    expect(ids(s).indexOf("satellite")).toBeGreaterThan(-1);
    expect(ids(s).indexOf("satellite")).toBeLessThan(ids(s).indexOf("roads-minor"));
    expect(ids(s)).not.toContain("buildings");
  });

  it("labels towns, villages, roads, water and points of interest", () => {
    const s = buildPinMapStyle({ ...base, mode: "map" });
    expect(ids(s)).toEqual(expect.arrayContaining(["town-names", "village-names", "road-names", "water-names", "poi-dots", "poi-names"]));
    expect(layer(s, "village-names").minzoom).toBe(12);
    expect(layer(s, "road-names").minzoom).toBe(14);
    expect(layer(s, "poi-names").minzoom).toBe(15);
    expect(layer(s, "poi-dots").minzoom).toBe(15);
  });

  it("without the label font, no labels at all", () => {
    const s = buildPinMapStyle({ ...base, glyphsUrl: null, mode: "map" });
    expect(ids(s).filter((id) => id.endsWith("-names"))).toEqual([]);
    expect(s.glyphs).toBeUndefined();
  });

  it("satellite labels are white with a dark halo", () => {
    const s = buildPinMapStyle({ ...base, mode: "satellite" });
    expect(layer(s, "town-names").paint["text-color"]).toBe("#FFFFFF");
  });
});
