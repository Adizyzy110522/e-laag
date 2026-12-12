import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, useColorScheme, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Camera, Map, Marker, type MapRef, type StyleSpecification } from "@maplibre/maplibre-react-native";
import { REGION_BOUNDS } from "../../../shared/places";
import { getGlyphsUrl } from "../map/glyphs";
import { streetFrom } from "../map/street";
import { buildPinMapStyle } from "../map/style";
import { getOfflineTilesUrl } from "../map/tiles";
import { townAt } from "../map/towns";
import { radius, spacing, type, useTheme } from "../theme";

export type Pick = { lat: number; lng: number; town: string | null; street: string | null };

const START: [number, number] = [124.79, 10.33]; // between Matalom, Bato and Hilongos
const ROAD_LAYERS = ["roads-major", "roads-minor"];
const NEAR_PX = 12; // how close to the tap a road has to be to count as "the street"
const STREET_ZOOM = 14; // below this, 12 px covers too much ground to name the right street

// The offline map for placing a place: tap anywhere to drop the pin there. The pin's town comes
// from the town borders and its street from the road names near the tap, all without internet.
export function LocationPicker({ lat, lng, onPick }: { lat: number | null; lng: number | null; onPick: (p: Pick) => void }) {
  const t = useTheme();
  const isDark = useColorScheme() === "dark";
  const mapRef = useRef<MapRef>(null);
  const [style, setStyle] = useState<StyleSpecification | null>(null);
  const [failed, setFailed] = useState(false);
  const pin: [number, number] | null = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) ? [lng, lat] : null;

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const tilesUrl = await getOfflineTilesUrl();
        const glyphsUrl = await getGlyphsUrl().catch(() => null); // labels are a bonus
        if (live) setStyle(buildPinMapStyle({ theme: t, isDark, tilesUrl, glyphsUrl }));
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [t, isDark]);

  const onPress = async (e: { nativeEvent: { lngLat: [number, number]; point: [number, number] } }) => {
    const [pLng, pLat] = e.nativeEvent.lngLat;
    const [x, y] = e.nativeEvent.point;
    let street: string | null = null;
    try {
      const zoom = (await mapRef.current?.getZoom()) ?? 0;
      if (zoom < STREET_ZOOM) throw new Error("zoomed out");
      const features = (await mapRef.current?.queryRenderedFeatures(
        [
          [x - NEAR_PX, y - NEAR_PX],
          [x + NEAR_PX, y + NEAR_PX],
        ],
        { layers: ROAD_LAYERS },
      )) ?? [];
      street = streetFrom(features as never);
    } catch {
      // Zoomed out or no answer: no street then; the town and the pin still count.
    }
    onPick({ lat: round(pLat), lng: round(pLng), town: townAt(pLng, pLat), street });
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ height: 280, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: t.border, backgroundColor: t.surface }}>
        {style ? (
          <Map
            ref={mapRef}
            style={{ flex: 1 }}
            mapStyle={style}
            attribution={false}
            logo={false}
            compass={false}
            touchRotate={false}
            touchPitch={false}
            onPress={onPress as never}
          >
            <Camera
              initialViewState={{ center: pin ?? START, zoom: pin ? 15 : 10 }}
              maxBounds={[REGION_BOUNDS[0], REGION_BOUNDS[1], REGION_BOUNDS[2], REGION_BOUNDS[3]]}
            />
            {pin ? (
              <Marker id="pin" lngLat={pin} anchor="bottom">
                <MaterialCommunityIcons name="map-marker" size={40} color={t.accent} />
              </Marker>
            ) : null}
          </Map>
        ) : failed ? (
          <Text style={[type.bodySmall, { color: t.textSecondary, padding: spacing.md }]}>The map couldn't load.</Text>
        ) : (
          <ActivityIndicator color={t.accent} style={{ flex: 1 }} />
        )}
      </View>
      <Text style={[type.bodySmall, { color: t.textSecondary }]}>
        {pin ? `Lat ${pin[1].toFixed(4)} · Lng ${pin[0].toFixed(4)}` : "Tap the map to drop the pin."}
      </Text>
    </View>
  );
}

// Six decimals is about 10 cm: plenty for a place, and tidy to store.
const round = (n: number) => Math.round(n * 1e6) / 1e6;
