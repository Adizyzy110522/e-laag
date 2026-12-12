import { memo, useMemo } from "react";
import { GeoJSONSource, Layer } from "@maplibre/maplibre-react-native";
import { palette } from "../../theme";
import { gpsColor, type GpsQuality } from "../../map/gps";

// Metres to on-screen pixels at each zoom, for the accuracy circle (as in E-Laag).
const metersToPixels = (meters: number, lat: number) => {
  const mPerPxAtZ0 = 156543.03392 * Math.cos((lat * Math.PI) / 180);
  return ["interpolate", ["exponential", 2], ["zoom"], 0, meters / mPerPxAtZ0, 22, (meters / mPerPxAtZ0) * 2 ** 22] as never;
};

const IS_ME = ["==", ["get", "kind"], "me"] as never;
const IS_LAST_KNOWN = ["==", ["get", "kind"], "lastKnown"] as never;

// "Me" on the map, drawn the way E-Laag draws it: a Parchment dot with a Carbon ring, a glow
// coloured by GPS quality and a faint accuracy circle; before the first fix, the last known
// spot as a dimmed dot. Purely for looking at.
export const MeLayers = memo(function MeLayers({
  position,
  lastKnown,
  accuracyM,
  quality,
}: {
  position: [number, number] | null;
  lastKnown: [number, number] | null;
  accuracyM: number | null;
  quality: GpsQuality;
}) {
  const data = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: position
        ? [{ type: "Feature" as const, properties: { kind: "me" }, geometry: { type: "Point" as const, coordinates: position } }]
        : lastKnown
          ? [{ type: "Feature" as const, properties: { kind: "lastKnown" }, geometry: { type: "Point" as const, coordinates: lastKnown } }]
          : [],
    }),
    [position, lastKnown],
  );
  if (!position && !lastKnown) return null;
  const glow = gpsColor(quality);
  return (
    <GeoJSONSource id="me" data={data}>
      <Layer
        id="me-last-known"
        type="circle"
        filter={IS_LAST_KNOWN}
        paint={{
          "circle-radius": 7,
          "circle-color": palette.parchment,
          "circle-opacity": 0.35,
          "circle-stroke-color": palette.carbon,
          "circle-stroke-width": 2,
          "circle-stroke-opacity": 0.6,
        }}
      />
      {/* Each layer sits directly in the source (the map gives every child its source id).
          With no fix yet their filter matches nothing, so they simply draw nothing. */}
      <Layer
        id="me-accuracy"
        type="circle"
        filter={IS_ME}
        paint={{
          "circle-radius": metersToPixels(accuracyM ?? 0, (position ?? lastKnown ?? [0, 10.35])[1]),
          "circle-color": glow,
          "circle-opacity": 0.08,
          "circle-stroke-color": glow,
          "circle-stroke-opacity": accuracyM == null ? 0 : 0.25,
          "circle-stroke-width": 1,
        }}
      />
      <Layer id="me-glow" type="circle" filter={IS_ME} paint={{ "circle-radius": 16, "circle-blur": 0.8, "circle-color": glow, "circle-opacity": 0.55 }} />
      <Layer
        id="me-dot"
        type="circle"
        filter={IS_ME}
        paint={{ "circle-radius": 7, "circle-color": palette.parchment, "circle-stroke-color": palette.carbon, "circle-stroke-width": 3 }}
      />
    </GeoJSONSource>
  );
});
