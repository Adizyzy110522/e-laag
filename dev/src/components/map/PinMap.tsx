import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Camera, Map, Marker, type CameraRef, type MapRef, type StyleSpecification } from "@maplibre/maplibre-react-native";
import { REGION_BOUNDS } from "../../../../shared/places";
import { getGlyphsUrl } from "../../map/glyphs";
import { nextZoom, panCenter, type Bounds, type PanDirection } from "../../map/nav";
import { streetFrom } from "../../map/street";
import { buildPinMapStyle, type MapMode } from "../../map/style";
import { getOfflineTilesUrl } from "../../map/tiles";
import { townAt } from "../../map/towns";
import { darkTheme, spacing, type } from "../../theme";
import { MapControls } from "./MapControls";
import { MeLayers } from "./MeLayers";
import type { MyLocation } from "../../map/useMyLocation";
import type { GpsQuality } from "../../map/gps";

export type Pick = { lat: number; lng: number; town: string | null; street: string | null };

const START: [number, number] = [124.79, 10.33]; // between Matalom, Bato and Hilongos
const ROAD_LAYERS = ["roads-major", "roads-minor"];
const NEAR_PX = 12; // how close to the tap a road has to be to count as "the street"
const STREET_ZOOM = 14; // below this, 12 px covers too much ground to name the right street
const MOVE_MS = 300;

type Props = {
  pin: [number, number] | null;
  mode: MapMode;
  onMode: (m: MapMode) => void;
  onPick: (p: Pick) => void;
  me: MyLocation;
  quality: GpsQuality;
  onExpand?: () => void;
  onClose?: () => void;
};

// The map itself, used both in the form and full screen: tap to drop the pin (its town comes
// from the town borders and its street from road names near the tap, all offline), with the
// NAV, Map/Satellite and expand buttons on top.
export function PinMap({ pin, mode, onMode, onPick, me, quality, onExpand, onClose }: Props) {
  const mapRef = useRef<MapRef>(null);
  const camRef = useRef<CameraRef>(null);
  const [style, setStyle] = useState<StyleSpecification | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const tilesUrl = await getOfflineTilesUrl();
        const glyphsUrl = await getGlyphsUrl().catch(() => null); // labels are a bonus
        if (live) setStyle(buildPinMapStyle({ mode, tilesUrl, glyphsUrl }));
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [mode]);

  const onPress = async (e: { nativeEvent: { lngLat: [number, number]; point: [number, number] } }) => {
    const [pLng, pLat] = e.nativeEvent.lngLat;
    const [x, y] = e.nativeEvent.point;
    let street: string | null = null;
    try {
      const zoom = (await mapRef.current?.getZoom()) ?? 0;
      if (zoom < STREET_ZOOM) throw new Error("zoomed out");
      const features =
        (await mapRef.current?.queryRenderedFeatures(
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

  const zoom = async (delta: 1 | -1) => {
    const now = (await mapRef.current?.getZoom().catch(() => null)) ?? null;
    if (now !== null) camRef.current?.zoomTo(nextZoom(now, delta), { duration: MOVE_MS });
  };
  const pan = async (dir: PanDirection) => {
    const visible = (await mapRef.current?.getBounds().catch(() => null)) ?? null;
    if (visible) camRef.current?.easeTo({ center: panCenter(visible as Bounds, dir), duration: MOVE_MS });
  };
  const goTo = (center: [number, number]) => camRef.current?.easeTo({ center, zoom: 16, duration: 600 });

  if (failed) return <Text style={[type.bodySmall, { color: darkTheme.textSecondary, padding: spacing.md }]}>The map couldn't load.</Text>;
  if (!style) return <ActivityIndicator color={darkTheme.accent} style={{ flex: 1 }} />;
  return (
    <View style={{ flex: 1 }}>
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
        // Android's scroll view grabs a drag natively, before the page's scroll lock can arrive.
        // When the map view owns the touch (and the grant returns true), React Native tells the
        // scroll view not to intercept, so drags and pinches stay with the map.
        {...({ onStartShouldSetResponder: () => true, onResponderGrant: () => true, onResponderTerminationRequest: () => false } as object)}
      >
        <Camera
          ref={camRef}
          initialViewState={{ center: pin ?? START, zoom: pin ? 15 : 10 }}
          maxBounds={[REGION_BOUNDS[0], REGION_BOUNDS[1], REGION_BOUNDS[2], REGION_BOUNDS[3]]}
        />
        {pin ? (
          <Marker id="pin" lngLat={pin} anchor="bottom">
            <MaterialCommunityIcons name="map-marker" size={40} color={darkTheme.accent} />
          </Marker>
        ) : null}
        <MeLayers position={me.position} lastKnown={me.lastKnown} accuracyM={me.accuracyM} quality={quality} />
      </Map>
      <MapControls
        mode={mode}
        onMode={onMode}
        onZoom={(d) => void zoom(d)}
        onPan={(d) => void pan(d)}
        onPin={pin ? () => goTo(pin) : undefined}
        onMe={me.position ? () => goTo(me.position!) : undefined}
        onExpand={onExpand}
        onClose={onClose}
      />
    </View>
  );
}

// Six decimals is about 10 cm: plenty for a place, and tidy to store.
const round = (n: number) => Math.round(n * 1e6) / 1e6;
