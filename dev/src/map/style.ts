import type { LayerSpecification, StyleSpecification } from "@maplibre/maplibre-react-native";
import { darkTheme, palette } from "../../../shared/theme";
import { LABEL_FONT } from "./glyphs";

export const OSM_ATTRIBUTION = "© OpenStreetMap contributors";
// The same free imagery E-Laag uses. Fine while the apps are free; revisit if that ever changes.
export const ESRI_TILE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
export const ESRI_ATTRIBUTION = "Powered by Esri · Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community";

export type MapMode = "map" | "satellite";

type Paint = Record<string, unknown>;

// The map for dropping a pin, always dark so it reads the same whatever the phone's theme.
// Everything comes from the bundled Region 8 map: land use, buildings, water, roads, and the
// names of towns, villages, roads, water and points of interest. In satellite mode Esri's
// imagery sits under the roads and labels. The layer ids "roads-major" and "roads-minor" are
// what the pin's street lookup reads, so they stay in both modes.
export function buildPinMapStyle(opts: { mode: MapMode; tilesUrl: string; glyphsUrl: string | null }): StyleSpecification {
  const { mode, tilesUrl, glyphsUrl } = opts;
  const t = darkTheme;
  const satellite = mode === "satellite";
  const v = { source: "osm" } as const;
  const width = (base: number) => ["interpolate", ["exponential", 1.6], ["zoom"], 10, base * 0.4, 16, base * 4] as never;
  const c = {
    water: "#2A3036",
    park: "#25302A",
    building: "rgba(246,244,241,0.06)",
    road: satellite ? "rgba(255,255,255,0.6)" : "rgba(246,244,241,0.4)",
    minor: satellite ? "rgba(255,255,255,0.35)" : "rgba(246,244,241,0.2)",
  };
  // Labels: theme colours on the dark map, white with a dark halo over the imagery.
  const ink = (main: boolean): Paint => ({
    "text-color": satellite ? "#FFFFFF" : main ? t.text : t.textSecondary,
    "text-halo-color": satellite ? "rgba(0,0,0,0.65)" : t.background,
    "text-halo-width": 1.5,
  });

  const layers: LayerSpecification[] = [
    { id: "background", type: "background", paint: { "background-color": t.background } },
    { id: "earth", type: "fill", ...v, "source-layer": "earth", paint: { "fill-color": t.background } },
    {
      id: "landuse",
      type: "fill",
      ...v,
      "source-layer": "landuse",
      filter: ["in", ["get", "kind"], ["literal", ["park", "forest", "wood", "nature_reserve", "grass", "farmland", "meadow", "orchard"]]],
      paint: { "fill-color": c.park },
    },
    { id: "water", type: "fill", ...v, "source-layer": "water", paint: { "fill-color": c.water } },
  ];

  // The offline map stays underneath, so the screen is never empty while imagery streams in.
  if (satellite) layers.push({ id: "satellite", type: "raster", source: "esri", paint: { "raster-fade-duration": 100 } });
  else layers.push({ id: "buildings", type: "fill", ...v, "source-layer": "buildings", minzoom: 14, paint: { "fill-color": c.building } });

  layers.push(
    {
      id: "roads-minor",
      type: "line",
      ...v,
      "source-layer": "roads",
      filter: ["in", ["get", "kind"], ["literal", ["minor_road", "path", "other"]]],
      minzoom: 13,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": c.minor, "line-width": width(0.8) },
    },
    {
      id: "roads-major",
      type: "line",
      ...v,
      "source-layer": "roads",
      filter: ["in", ["get", "kind"], ["literal", ["highway", "major_road", "medium_road"]]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": c.road, "line-width": width(1.4) },
    },
  );

  if (glyphsUrl) {
    const font = [LABEL_FONT];
    const isTown = ["in", ["get", "kind_detail"], ["literal", ["city", "town"]]] as never;
    layers.push(
      {
        id: "water-names",
        type: "symbol",
        ...v,
        "source-layer": "water",
        filter: ["has", "name"],
        layout: { "text-field": ["get", "name"], "text-font": font, "text-size": 11, "text-max-width": 8 },
        paint: { ...ink(false), "text-color": satellite ? "#FFFFFF" : "#8FA3B3" },
      },
      {
        id: "road-names",
        type: "symbol",
        ...v,
        "source-layer": "roads",
        minzoom: 14,
        filter: ["has", "name"],
        layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": font, "text-size": 11 },
        paint: ink(false),
      },
      {
        id: "poi-dots",
        type: "circle",
        ...v,
        "source-layer": "pois",
        minzoom: 15,
        filter: ["has", "name"],
        paint: { "circle-radius": 3, "circle-color": palette.carmineLight, "circle-stroke-color": t.background, "circle-stroke-width": 1 },
      },
      {
        id: "poi-names",
        type: "symbol",
        ...v,
        "source-layer": "pois",
        minzoom: 15,
        filter: ["has", "name"],
        layout: {
          "text-field": ["get", "name"],
          "text-font": font,
          "text-size": 11,
          "text-max-width": 8,
          "text-anchor": "left",
          "text-offset": [0.6, 0],
          "text-optional": true,
        },
        paint: ink(false),
      },
      {
        id: "village-names",
        type: "symbol",
        ...v,
        "source-layer": "places",
        minzoom: 12,
        filter: ["all", ["==", ["get", "kind"], "locality"], ["has", "kind_detail"], ["!", isTown]],
        layout: { "text-field": ["get", "name"], "text-font": font, "text-size": 11, "text-max-width": 8 },
        paint: ink(false),
      },
      {
        id: "town-names",
        type: "symbol",
        ...v,
        "source-layer": "places",
        filter: ["all", ["==", ["get", "kind"], "locality"], ["any", ["!", ["has", "kind_detail"]], isTown]],
        layout: { "text-field": ["get", "name"], "text-font": font, "text-size": 13, "text-max-width": 8 },
        paint: ink(true),
      },
    );
  }

  return {
    version: 8,
    ...(glyphsUrl ? { glyphs: glyphsUrl } : {}),
    sources: {
      osm: { type: "vector", url: tilesUrl, attribution: OSM_ATTRIBUTION },
      ...(satellite
        ? {
            esri: {
              type: "raster" as const,
              tiles: [ESRI_TILE_URL],
              // Esri serves 256 px tiles; calling them 512 fetches a zoom lower (about 4x fewer
              // downloads) for slightly softer imagery, as in E-Laag.
              tileSize: 512,
              maxzoom: 19,
              attribution: ESRI_ATTRIBUTION,
            },
          }
        : {}),
    },
    layers,
  } as StyleSpecification;
}
