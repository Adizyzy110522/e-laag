import { darkTheme, lightTheme } from "../../theme/brand";
import { buildMapStyle, ESRI_ATTRIBUTION, ESRI_TILE_URL, OSM_ATTRIBUTION } from "../style";

const bg = (s: ReturnType<typeof buildMapStyle>) => {
  const layer = s.layers[0];
  return layer.type === "background" ? layer.paint?.["background-color"] : undefined;
};

test("map mode uses theme background and no esri source", () => {
  const s = buildMapStyle({ theme: lightTheme, isDark: false, mode: "map", tilesUrl: "pmtiles://x" });
  expect(bg(s)).toBe(lightTheme.background);
  expect(Object.keys(s.sources)).not.toContain("esri");
});

test("dark theme background", () => {
  const s = buildMapStyle({ theme: darkTheme, isDark: true, mode: "map", tilesUrl: "pmtiles://x" });
  expect(bg(s)).toBe(darkTheme.background);
});

test("satellite mode adds esri raster with exact url", () => {
  const s = buildMapStyle({ theme: lightTheme, isDark: false, mode: "satellite", tilesUrl: "pmtiles://x" });
  expect(s.sources.esri).toMatchObject({ type: "raster", tiles: [ESRI_TILE_URL] });
  expect(s.layers.some((l) => l.type === "raster" && l.source === "esri")).toBe(true);
});

test("offline vector source uses given url", () => {
  const s = buildMapStyle({ theme: lightTheme, isDark: false, mode: "map", tilesUrl: "pmtiles://abc" });
  expect(Object.values(s.sources)).toContainEqual(
    expect.objectContaining({ type: "vector", url: "pmtiles://abc" }),
  );
});

test("without glyphs there are no text layers", () => {
  for (const mode of ["map", "satellite"] as const) {
    const s = buildMapStyle({ theme: lightTheme, isDark: false, mode, tilesUrl: "pmtiles://x" });
    expect(s.layers.some((l) => l.type === "symbol")).toBe(false);
    expect(s.glyphs).toBeUndefined();
  }
});

test("with glyphs, town and city names are labelled in both modes", () => {
  for (const mode of ["map", "satellite"] as const) {
    const s = buildMapStyle({
      theme: lightTheme,
      isDark: false,
      mode,
      tilesUrl: "pmtiles://x",
      glyphsUrl: "file:///g/{fontstack}/{range}.pbf",
    });
    expect(s.glyphs).toBe("file:///g/{fontstack}/{range}.pbf");
    const towns = s.layers.find((l) => l.id === "places-towns");
    expect(towns).toMatchObject({ type: "symbol", source: "osm", "source-layer": "places" });
    expect(JSON.stringify((towns as { filter: unknown }).filter)).toBe(
      JSON.stringify(["all", ["==", ["get", "kind"], "locality"], ["in", ["get", "kind_detail"], ["literal", ["city", "town"]]]]),
    );
    expect((towns as { layout: Record<string, unknown> }).layout["text-font"]).toEqual(["NotoSansMedium"]);
    expect(s.layers.at(-1)?.id).toBe("places-towns"); // labels on top of the soft edge
  }
});

test("a soft edge hides everything outside Region 8, over the satellite imagery too", () => {
  for (const mode of ["map", "satellite"] as const) {
    const s = buildMapStyle({ theme: lightTheme, isDark: false, mode, tilesUrl: "pmtiles://x" });
    const ids = s.layers.map((l) => l.id);
    const mask = s.layers.find((l) => l.id === "edge-mask");
    const feather = s.layers.find((l) => l.id === "edge-feather");
    expect(mask).toMatchObject({ type: "fill", source: "edge", paint: { "fill-color": lightTheme.background } });
    expect(feather).toMatchObject({ type: "line", source: "edge", paint: { "line-color": lightTheme.background } });
    expect((feather as unknown as { paint: Record<string, number> }).paint["line-blur"]).toBeGreaterThan(0);
    // above the basemap, satellite and roads
    for (const below of ["water", "roads-major", ...(mode === "satellite" ? ["satellite"] : [])])
      expect(ids.indexOf("edge-mask")).toBeGreaterThan(ids.indexOf(below));
    // the mask is the world with a hole exactly at the Region 8 box
    const data = (s.sources.edge as { data: { features: { geometry: { type: string; coordinates: number[][][] } }[] } }).data;
    const poly = data.features.find((f) => f.geometry.type === "Polygon")!.geometry.coordinates;
    expect(poly[1]).toEqual([[124.0, 9.9], [124.0, 12.65], [126.1, 12.65], [126.1, 9.9], [124.0, 9.9]]);
  }
});

test("attribution constants match required copy", () => {
  expect(ESRI_TILE_URL).toBe(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  );
  expect(OSM_ATTRIBUTION).toBe("© OpenStreetMap contributors");
  expect(ESRI_ATTRIBUTION).toEqual([
    "Powered by Esri",
    "Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
  ]);
});

test("satellite keeps offline vector layers under the imagery", () => {
  const s = buildMapStyle({ theme: lightTheme, isDark: false, mode: "satellite", tilesUrl: "pmtiles://x" });
  const ids = s.layers.map((l) => l.id);
  expect(ids.indexOf("water")).toBeGreaterThan(-1);
  expect(ids.indexOf("water")).toBeLessThan(ids.indexOf("satellite"));
});

test("satellite raster fades fast and uses 512 tiles", () => {
  const s = buildMapStyle({ theme: lightTheme, isDark: false, mode: "satellite", tilesUrl: "pmtiles://x" });
  expect(s.sources.esri).toMatchObject({ tileSize: 512 });
  const r = s.layers.find((l) => l.id === "satellite");
  expect(r?.type === "raster" && r.paint?.["raster-fade-duration"]).toBe(100);
});

describe("negative style (intro)", () => {
  const { buildNegativeStyle } = require("../style");
  const { palette } = require("../../theme/brand");
  const paint = (s: { layers: { id: string; paint?: Record<string, unknown> }[] }, id: string) =>
    s.layers.find((l) => l.id === id)?.paint ?? {};

  test("dark theme: light land, charcoal roads, faint red terrain", () => {
    const s = buildNegativeStyle({ tilesUrl: "pmtiles://x", isDark: true });
    expect(paint(s, "earth")["fill-color"]).toBe(palette.parchment);
    expect(paint(s, "roads")["line-color"]).toBe(palette.carbon);
    expect(paint(s, "parks")["fill-color"]).toBe(palette.carmine);
    expect(paint(s, "parks")["fill-opacity"]).toBeLessThan(0.3);
  });

  test("negativeColors exposes the inverted land and ink", () => {
    const { negativeColors } = require("../style");
    expect(negativeColors(true)).toEqual({ land: palette.parchment, ink: palette.carbon });
    expect(negativeColors(false)).toEqual({ land: palette.carbon, ink: palette.parchment });
  });

  test("light theme inverts the other way: dark land, light roads", () => {
    const s = buildNegativeStyle({ tilesUrl: "pmtiles://x", isDark: false });
    expect(paint(s, "earth")["fill-color"]).toBe(palette.carbon);
    expect(paint(s, "roads")["line-color"]).toBe(palette.parchment);
  });

  test("no labels and no satellite", () => {
    const s = buildNegativeStyle({ tilesUrl: "pmtiles://x", isDark: true });
    expect(s.layers.some((l: { type: string }) => l.type === "symbol" || l.type === "raster")).toBe(false);
  });
});
