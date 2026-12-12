import { useEffect, useState } from "react";
import { Modal, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { gpsQuality } from "../map/gps";
import type { MapMode } from "../map/style";
import { useMyLocation } from "../map/useMyLocation";
import { townAt } from "../map/towns";
import { darkTheme, radius, spacing, type, useTheme } from "../theme";
import { PinMap, type Pick } from "./map/PinMap";

export type { Pick } from "./map/PinMap";

// The offline map for placing a place: tap anywhere to drop the pin there, in the form or full
// screen. Under the map: the pin's town and street (when known) and its coordinates.
// `onTouchingChange` reports a finger on the map, so the screen can stop scrolling meanwhile and
// let a drag move the map instead of the page.
export function LocationPicker({
  lat,
  lng,
  onPick,
  onTouchingChange,
}: {
  lat: number | null;
  lng: number | null;
  onPick: (p: Pick) => void;
  onTouchingChange?: (touching: boolean) => void;
}) {
  const t = useTheme();
  const [mode, setMode] = useState<MapMode>("map");
  const me = useMyLocation(true); // only for the "me" dot; never saved, never the pin
  const [now, setNow] = useState(() => Date.now());
  // Re-judge the GPS every second while there's a fix, so the glow fades as fixes grow old.
  useEffect(() => {
    if (me.lastFixAt === null) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [me.lastFixAt]);
  const quality = gpsQuality(me.accuracyM, me.lastFixAt, now);
  const insets = useSafeAreaInsets();
  const [full, setFull] = useState(false);
  const [lastPick, setLastPick] = useState<Pick | null>(null);
  // The finger that taps expand lifts inside the full-screen map, out of the form's sight, so
  // tell the form it's free to scroll again right away.
  const openFull = () => {
    onTouchingChange?.(false);
    setFull(true);
  };
  const pick = (p: Pick) => {
    setLastPick(p);
    onPick(p);
  };
  const pin: [number, number] | null = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) ? [lng, lat] : null;

  return (
    <View style={{ gap: spacing.sm }}>
      <View
        testID="map-touch"
        onTouchStart={() => onTouchingChange?.(true)}
        onTouchEnd={() => onTouchingChange?.(false)}
        onTouchCancel={() => onTouchingChange?.(false)}
        style={{ height: 280, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: t.border, backgroundColor: darkTheme.background }}
      >
        <PinMap pin={pin} mode={mode} onMode={setMode} onPick={pick} me={me} quality={quality} onExpand={openFull} />
      </View>
      <Text testID="pin-details" style={[type.bodySmall, { color: t.textSecondary }]}>
        {pin ? pinDetails(pin, lastPick) : "Tap the map to drop the pin."}
      </Text>
      <Modal visible={full} animationType="fade" onRequestClose={() => setFull(false)} statusBarTranslucent>
        <View testID="map-fullscreen" style={{ flex: 1, backgroundColor: darkTheme.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <PinMap pin={pin} mode={mode} onMode={setMode} onPick={pick} me={me} quality={quality} onClose={() => setFull(false)} />
        </View>
      </Modal>
    </View>
  );
}

// "Bato · Rizal Street · Lat 10.3291 · Lng 124.7882". The street is only known right after a tap
// (it's read from the map); the town can always be worked out offline from the pin.
function pinDetails(pin: [number, number], lastPick: Pick | null): string {
  const fresh = lastPick && lastPick.lng === pin[0] && lastPick.lat === pin[1] ? lastPick : null;
  const town = fresh ? fresh.town : townAt(pin[0], pin[1]);
  const street = fresh?.street ?? null;
  return [town, street, `Lat ${pin[1].toFixed(4)} · Lng ${pin[0].toFixed(4)}`].filter(Boolean).join(" · ");
}
