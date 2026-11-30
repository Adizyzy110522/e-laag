import type {
  LayerSpecification,
  StyleSpecification,
} from "@maplibre/maplibre-react-native";
import { palette, type Theme } from "../theme/brand";
import { REGION_BOUNDS } from "./bounds";
import { LABEL_FONT } from "./glyphs";

export const ESRI_TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
export const OSM_ATTRIBUTION = "© OpenStreetMap contributors";
export const ESRI_ATTRIBUTION = [
  "Powered by Esri",
  "Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
];

export type MapMode = "map" | "satellite";

type LineWidth = NonNullable<
  Extract<LayerSpecification, { type: "line" }>["paint"]
>["line-width"];

// The world with a hole at the Region 8 box, plus the box outline: drawn in
// the background colour (outline blurred) so the map fades out at the edge
// of the offline area instead of being cut off.
function edgeMask() {
  const [w, s, e, n] = REGION_BOUNDS;
  const box = [[w, s], [w, n], [e, n], [e, s], [w, s]];
  const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  return {
    type: "FeatureCollection" as const,
    features: [
      { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [world, box] } },
      { type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: box } },
    ],
  };
}

// Protomaps basemap layers: earth, water, landuse, buildings, roads, places.
// Town and city names need the bundled label font (glyphsUrl); without it
// the map is drawn without labels.
export function buildMapStyle(opts: {
  theme: Theme;
  isDark: boolean;
  mode: MapMode;
  tilesUrl: string;
  glyphsUrl?: string | null;
}): StyleSpecification {
  const { theme, isDark, mode, tilesUrl, glyphsUrl } = opts;
  const satellite = mode === "satellite";

  const c = {
    water: isDark ? "#2A3036" : "#D9DEE2",
    park: isDark ? "#25302A" : "#E4E8DD",
    building: isDark ? "rgba(246,244,241,0.06)" : "rgba(23,23,23,0.06)",
    road: satellite
      ? "rgba(255,255,255,0.55)"
      : isDark
        ? "rgba(246,244,241,0.35)"
        : palette.charcoal,
    minorRoad: satellite
      ? "rgba(255,255,255,0.35)"
      : isDark
        ? "rgba(246,244,241,0.18)"
        : "rgba(82,82,82,0.45)",
  };

  const v = { source: "osm" } as const;
  const roadWidth = (base: number): LineWidth =>
    ["interpolate", ["exponential", 1.6], ["zoom"], 10, base * 0.4, 16, base * 4];

  const layers: LayerSpecification[] = [
    { id: "background", type: "background", paint: { "background-color": theme.background } },
  ];

  // The offline map is always drawn; in satellite mode the imagery covers it,
  // so the screen is never empty while satellite tiles stream in.
  layers.push(
    { id: "earth", type: "fill", ...v, "source-layer": "earth", paint: { "fill-color": theme.background } },
    {
      id: "parks",
      type: "fill",
      ...v,
      "source-layer": "landuse",
      filter: ["in", ["get", "kind"], ["literal", ["park", "forest", "wood", "nature_reserve", "grass", "farmland"]]],
      paint: { "fill-color": c.park },
    },
    { id: "water", type: "fill", ...v, "source-layer": "water", paint: { "fill-color": c.water } },
  );
  if (satellite) {
    layers.push({
      id: "satellite",
      type: "raster",
      source: "esri",
      paint: { "raster-fade-duration": 100 },
    });
  } else {
    layers.push({
      id: "buildings",
      type: "fill",
      ...v,
      "source-layer": "buildings",
      minzoom: 14,
      paint: { "fill-color": c.building },
    });
  }

  layers.push(
    {
      id: "roads-minor",
      type: "line",
      ...v,
      "source-layer": "roads",
      filter: ["in", ["get", "kind"], ["literal", ["minor_road", "path", "other"]]],
      minzoom: 13,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": c.minorRoad, "line-width": roadWidth(0.6) },
    },
    {
      id: "roads-major",
      type: "line",
      ...v,
      "source-layer": "roads",
      filter: ["in", ["get", "kind"], ["literal", ["highway", "major_road", "medium_road"]]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": c.road, "line-width": roadWidth(1.2) },
    },
  );

  // Soft edge of the offline area, over the basemap and satellite imagery.
  layers.push(
    { id: "edge-mask", type: "fill", source: "edge", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": theme.background } },
    {
      id: "edge-feather",
      type: "line",
      source: "edge",
      filter: ["==", ["geometry-type"], "LineString"],
      paint: { "line-color": theme.background, "line-width": 28, "line-blur": 24 },
    },
  );

  if (glyphsUrl) {
    layers.push({
      id: "places-towns",
      type: "symbol",
      ...v,
      "source-layer": "places",
      filter: ["all", ["==", ["get", "kind"], "locality"], ["in", ["get", "kind_detail"], ["literal", ["city", "town"]]]],
      layout: {
        "text-field": ["get", "name"],
        "text-font": [LABEL_FONT],
        "text-size": ["interpolate", ["linear"], ["zoom"], 7, ["match", ["get", "kind_detail"], "city", 12, 10], 13, ["match", ["get", "kind_detail"], "city", 16, 14]],
        "text-max-width": 8,
        "text-padding": 4,
        // bigger places win when labels collide
        "symbol-sort-key": ["-", 0, ["coalesce", ["get", "population"], 0]],
      },
      paint: {
        "text-color": satellite ? "#FFFFFF" : theme.text,
        "text-halo-color": satellite ? "rgba(0,0,0,0.65)" : theme.background,
        "text-halo-width": 1.5,
      },
    });
  }

  return {
    version: 8,
    ...(glyphsUrl ? { glyphs: glyphsUrl } : {}),
    sources: {
      osm: { type: "vector", url: tilesUrl, attribution: OSM_ATTRIBUTION },
      edge: { type: "geojson", data: edgeMask() },
      ...(satellite
        ? {
            esri: {
              type: "raster" as const,
              tiles: [ESRI_TILE_URL],
              // Esri serves 256px tiles; declaring 512 makes MapLibre fetch one
              // zoom level lower (~4x fewer downloads), slightly softer imagery.
              tileSize: 512,
              maxzoom: 19,
              attribution: ESRI_ATTRIBUTION.join(" · "),
            },
          }
        : {}),
    },
    layers,
  };
}

/** The intro's inverted palette: land fill and road/coast ink, swapped from the theme. */
export function negativeColors(isDark: boolean): { land: string; ink: string } {
  return isDark ? { land: palette.parchment, ink: palette.carbon } : { land: palette.carbon, ink: palette.parchment };
}

/**
 * The intro's "negative" of the map: the theme's colours inverted with the
 * brand palette (dark theme: light land, charcoal roads; light theme: the
 * other way round), faint red on parks and terrain. No labels or imagery.
 */
export function buildNegativeStyle(opts: { tilesUrl: string; isDark: boolean }): StyleSpecification {
  const { tilesUrl, isDark } = opts;
  const { land, ink } = negativeColors(isDark);
  const v = { source: "osm" } as const;
  return {
    version: 8,
    sources: { osm: { type: "vector", url: tilesUrl, attribution: OSM_ATTRIBUTION } },
    layers: [
      { id: "background", type: "background", paint: { "background-color": ink } },
      { id: "earth", type: "fill", ...v, "source-layer": "earth", paint: { "fill-color": land } },
      {
        id: "parks",
        type: "fill",
        ...v,
        "source-layer": "landuse",
        filter: ["in", ["get", "kind"], ["literal", ["park", "forest", "wood", "nature_reserve", "grass", "farmland"]]],
        paint: { "fill-color": palette.carmine, "fill-opacity": 0.18 },
      },
      { id: "water", type: "fill", ...v, "source-layer": "water", paint: { "fill-color": ink, "fill-opacity": 0.85 } },
      {
        id: "roads",
        type: "line",
        ...v,
        "source-layer": "roads",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ink,
          "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 10, 0.6, 16, 5],
        },
      },
    ],
  };
}
