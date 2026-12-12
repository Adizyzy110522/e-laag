import type { LayerSpecification, StyleSpecification } from "@maplibre/maplibre-react-native";
import type { Theme } from "../../../shared/theme";
import { LABEL_FONT } from "./glyphs";

export const OSM_ATTRIBUTION = "© OpenStreetMap contributors";

// A plain map for dropping a pin: land, water, roads (named, so the street is easy to find)
// and town names. The layer ids "roads-major" and "roads-minor" are what the pin's street
// lookup reads.
export function buildPinMapStyle(opts: { theme: Theme; isDark: boolean; tilesUrl: string; glyphsUrl: string | null }): StyleSpecification {
  const { theme, isDark, tilesUrl, glyphsUrl } = opts;
  const v = { source: "osm" } as const;
  const water = isDark ? "#2A3036" : "#D9DEE2";
  const road = isDark ? "rgba(246,244,241,0.4)" : "#525252";
  const minor = isDark ? "rgba(246,244,241,0.2)" : "rgba(82,82,82,0.45)";
  const width = (base: number) => ["interpolate", ["exponential", 1.6], ["zoom"], 10, base * 0.4, 16, base * 4] as never;

  const layers: LayerSpecification[] = [
    { id: "background", type: "background", paint: { "background-color": theme.background } },
    { id: "earth", type: "fill", ...v, "source-layer": "earth", paint: { "fill-color": theme.background } },
    { id: "water", type: "fill", ...v, "source-layer": "water", paint: { "fill-color": water } },
    {
      id: "roads-minor",
      type: "line",
      ...v,
      "source-layer": "roads",
      filter: ["in", ["get", "kind"], ["literal", ["minor_road", "path", "other"]]],
      minzoom: 13,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": minor, "line-width": width(0.8) },
    },
    {
      id: "roads-major",
      type: "line",
      ...v,
      "source-layer": "roads",
      filter: ["in", ["get", "kind"], ["literal", ["highway", "major_road", "medium_road"]]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": road, "line-width": width(1.4) },
    },
  ];

  if (glyphsUrl) {
    layers.push(
      {
        id: "road-names",
        type: "symbol",
        ...v,
        "source-layer": "roads",
        minzoom: 14,
        filter: ["has", "name"],
        layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": [LABEL_FONT], "text-size": 11 },
        paint: { "text-color": theme.textSecondary, "text-halo-color": theme.background, "text-halo-width": 1.5 },
      },
      {
        id: "town-names",
        type: "symbol",
        ...v,
        "source-layer": "places",
        filter: ["==", ["get", "kind"], "locality"],
        layout: { "text-field": ["get", "name"], "text-font": [LABEL_FONT], "text-size": 13, "text-max-width": 8 },
        paint: { "text-color": theme.text, "text-halo-color": theme.background, "text-halo-width": 1.5 },
      },
    );
  }

  return {
    version: 8,
    ...(glyphsUrl ? { glyphs: glyphsUrl } : {}),
    sources: { osm: { type: "vector", url: tilesUrl, attribution: OSM_ATTRIBUTION } },
    layers,
  };
}
