import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Linking, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNetworkState } from "expo-network";
import {
  Camera,
  Layer,
  Map,
  Marker,
  type CameraRef,
  type LngLatBounds,
  type MapRef,
} from "@maplibre/maplibre-react-native";
import { fonts, palette, radius, type, useTheme, useThemeMode } from "../theme/brand";
import {
  bearingDegrees,
  compassPoint,
  distanceMeters,
  formatDistance,
  HERE_RADIUS_M,
  type LngLat,
} from "../map/geo";
import { useRoute } from "../map/useRoute";
import type { Route } from "../map/route";
import { buildMapStyle, ESRI_ATTRIBUTION, OSM_ATTRIBUTION, type MapMode } from "../map/style";
import { getOfflineTilesUrl } from "../map/tiles";
import { getGlyphsUrl } from "../map/glyphs";
import { useUserLocation } from "../map/useUserLocation";
import { gpsQuality, gpsStatus, type GpsStatus } from "../map/gps";
import { nextGpsTip } from "../map/gpsTip";
import { GpsTip } from "./map/GpsTip";
import { HereLabel } from "./map/HereLabel";
import { BOUNDARY_ATTRIBUTION, hereText, whereAmI } from "../map/whereAmI";
import { MAX_ZOOM, MIN_ZOOM, OFFLINE_BOUNDS } from "../map/bounds";
import { configureMapCache } from "../map/preload";
import { LiveCompass } from "./map/Compass";
import { GpsChip } from "./map/GpsChip";
import { InfoCard } from "./map/InfoCard";
import { PulsingPin } from "./map/PulsingPin";
import { NavLayers } from "./map/NavLayers";
import { HeadingArrow } from "./map/HeadingArrow";
import { useNow } from "./map/useNow";
import { useIntro } from "./map/useIntro";
import { IntroScan } from "./map/IntroScan";
import { useOutro } from "./map/useOutro";
import { INTRO, OUTRO } from "../map/intro";

const NOTICE_MS = 3000;
const SATELLITE_OFFLINE = "Satellite needs internet";

/** Card line: road distance + general direction, or why there's none. */
function describeTrip(
  denied: boolean,
  position: LngLat | null,
  target: LngLat,
  route: (Route & { byRoad: boolean; fail?: "noRoad" | "noConnection" }) | null,
): string {
  if (denied) return "Turn on location to see how far you are";
  if (!position) return "Finding your location…";
  if (distanceMeters(position, target) < HERE_RADIUS_M) return "You're here";
  if (!route) return "Finding your location…";
  const dist = formatDistance(route.distanceM);
  if (!route.byRoad)
    return `${dist} · ${route.fail === "noConnection" ? "No road connection" : "No road nearby"} · straight line`;
  const p = compassPoint(bearingDegrees(position, target));
  return `${dist} by road · ${p.name} ${p.arrow}`;
}

const boundsOf = (a: LngLat, b: LngLat): LngLatBounds => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[0], b[0]),
  Math.max(a[1], b[1]),
];

export function PlaceMapModal({
  visible,
  onClose,
  place,
}: {
  visible: boolean;
  onClose: () => void;
  place: { name: string; location: { lat: number; lng: number } };
}) {
  const t = useTheme();
  const { isDark } = useThemeMode();
  const insets = useSafeAreaInsets();
  const net = useNetworkState();
  const loc = useUserLocation(visible);
  const now = useNow(visible);
  // The map is declared before mapReady exists; the intro waits for its style.
  const [mapReady, setMapReady] = useState(false);
  const [negativeDrawn, setNegativeDrawn] = useState(false);
  // The scan down starts once both the real map and its negative have drawn (max 1.5 s from opening).
  const intro = useIntro(visible, mapReady && negativeDrawn);
  const routeShown = intro.phase === "hud" || intro.phase === "done";
  const cam = useRef<CameraRef>(null);
  const mapRef = useRef<MapRef>(null);
  const { width } = useWindowDimensions();
  // Closing: HUD out → zoom in toward the screen centre while fading to black → details page fades in.
  const outro = useOutro({
    visible,
    hud: intro.hud,
    hudShown: routeShown,
    zoomIn: (ms) => {
      Promise.resolve()
        .then(() => mapRef.current?.getZoom()) // a synchronous throw (no native handle yet) lands in .catch
        .then((z) => z !== undefined && cam.current?.zoomTo(z + OUTRO.zoomDelta, { duration: ms }))
        .catch(() => {});
    },
    onDone: onClose,
  });
  const closing = outro.phase !== "idle";
  const revealing = outro.phase === "reveal";
  // The real map is a SurfaceView: it can't be clipped or faded, so while the
  // band wipes up over the details page it waits off-screen (moved by layout,
  // which a SurfaceView honours, not by a transform).
  const parked = intro.phase === "wipeUp";
  const fitted = useRef(false);
  const activeSince = useRef(Date.now());

  const [mode, setMode] = useState<MapMode>("map");
  const [tilesUrl, setTilesUrl] = useState<string | null>(null);
  const [glyphsUrl, setGlyphsUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tip, setTip] = useState<{ text: string; ms: number } | null>(null);
  const tipPrev = useRef<GpsStatus | null>(null);
  const tipLastWeakAt = useRef<number | null>(null);

  const target = useMemo<LngLat>(
    () => [place.location.lng, place.location.lat],
    [place.location.lng, place.location.lat],
  );
  const offline = net.isInternetReachable === false || net.isConnected === false;
  const shownMode: MapMode = mode === "satellite" && offline ? "map" : mode;

  const quality = gpsQuality(loc.accuracyM, loc.lastFixAt, now);
  const status = gpsStatus({
    quality,
    denied: loc.status === "denied",
    activeSince: activeSince.current,
    now,
    lastFixAt: loc.lastFixAt,
  });

  // Load the bundled map file; reset per-open state when closed.
  useEffect(() => {
    if (!visible) {
      fitted.current = false;
      setMapReady(false);
      setNegativeDrawn(false);
      setMode("map");
      setNotice(null);
      setTip(null);
      tipPrev.current = null;
      tipLastWeakAt.current = null;
      return;
    }
    activeSince.current = Date.now();
    configureMapCache();
    let live = true;
    // Labels are optional: without the font the map is drawn unlabelled.
    Promise.all([getOfflineTilesUrl(), getGlyphsUrl().catch(() => null)])
      .then(([u, g]) => {
        if (!live) return;
        setGlyphsUrl(g);
        setTilesUrl(u);
      })
      .catch(() => live && setNotice("The offline map couldn't load"));
    return () => {
      live = false;
    };
  }, [visible]);

  // GPS tooltip on status changes, once the intro is over.
  useEffect(() => {
    if (!visible || intro.phase !== "done") return;
    const now = Date.now();
    const next = nextGpsTip(tipPrev.current, status, tipLastWeakAt.current, now);
    tipPrev.current = status;
    if (!next) return;
    if (next.weak) tipLastWeakAt.current = now;
    setTip(next);
  }, [visible, status, intro.phase]);

  useEffect(() => {
    if (!tip) return;
    const id = setTimeout(() => setTip(null), tip.ms);
    return () => clearTimeout(id);
  }, [tip]);

  // Short-lived notices (e.g. satellite with no signal).
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice]);

  // Lost signal while on satellite: fall back to the map and say why.
  useEffect(() => {
    if (mode === "satellite" && offline) setNotice(SATELLITE_OFFLINE);
  }, [mode, offline]);

  const chooseMode = (m: MapMode) => {
    if (m === "satellite" && offline) {
      setNotice(SATELLITE_OFFLINE);
      return;
    }
    setMode(m);
  };

  const fit = () => {
    // Far apart: frame both pins clear of the HUD. At the place (or no fix):
    // street level, since fitting a near-zero-size box would overzoom.
    if (loc.position && distanceMeters(loc.position, target) >= HERE_RADIUS_M) {
      cam.current?.fitBounds(boundsOf(loc.position, target), {
        padding: { top: insets.top + 150, bottom: insets.bottom + 190, left: 60, right: 90 },
        duration: 700,
      });
    } else {
      cam.current?.flyTo({ center: target, zoom: loc.position ? 17 : 15, duration: 700 });
    }
  };

  // First GPS fix: frame both pins, once per open. Waits for the style (the
  // native camera drops earlier commands) and for the intro to finish, so
  // the real map and its negative copy keep the same view during the scan.
  const introDone = intro.phase === "done";

  // Going back mid-opening: freeze the opening where it is; the closing takes over.
  const stopIntro = intro.stop;
  useEffect(() => {
    if (closing) stopIntro();
  }, [closing, stopIntro]);

  useEffect(() => {
    if (loc.status === "ready" && mapReady && introDone && !fitted.current) {
      fitted.current = true;
      fit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.status, mapReady, introDone]);

  const style = useMemo(
    () => (tilesUrl ? buildMapStyle({ theme: t, isDark, mode: shownMode, tilesUrl, glyphsUrl }) : null),
    [t, isDark, shownMode, tilesUrl, glyphsUrl],
  );

  const route = useRoute(loc.position, target);
  const posLng = loc.position?.[0];
  const posLat = loc.position?.[1];
  const here = useMemo(
    () => (posLng === undefined || posLat === undefined ? null : hereText(whereAmI([posLng, posLat]))),
    [posLng, posLat],
  );
  const cardLine = describeTrip(loc.status === "denied", loc.position, target, route);

  const hudSurface = { backgroundColor: t.surface + "EB", borderWidth: 1, borderColor: t.border };
  // Staggered HUD entrance: each element animates over its own slice of the intro's HUD phase.
  // Built once per intro value (not per render), so re-renders don't rebuild native animation nodes.
  const hudAnim = useMemo(() => {
    const at = (start: number, end: number, from = 0, to = 1) =>
      intro.hud.interpolate({ inputRange: [start, end], outputRange: [from, to], extrapolate: "clamp" });
    return {
      topOpacity: at(0, 0.6),
      topY: at(0, 0.6, -12, 0),
      compassOpacity: at(0.2, 0.8),
      compassScale: at(0.2, 0.8, 0.8, 1),
      bottomOpacity: at(0.4, 1),
      bottomY: at(0.4, 1, 16, 0),
    };
  }, [intro.hud]);

  return (
    <Modal testID="place-map-modal" visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={outro.close}>
      <View style={{ flex: 1 }}>
        {!revealing && (
        <View
          testID="real-map"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            width,
            left: parked ? width * 2 : 0,
            backgroundColor: t.background,
          }}
        >
        {style && (
          <Map
            ref={mapRef}
            style={{ flex: 1 }}
            mapStyle={style}
            attribution={false}
            logo={false}
            compass={false}
            touchRotate={false}
            touchPitch={false}
            onDidFinishLoadingStyle={() => setMapReady(true)}
          >
            {/* Intro: roads and coastlines light up neon while the scan passes */}
            <Layer
              id="roads-neon"
              type="line"
              source="osm"
              source-layer="roads"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": palette.carmineLight,
                "line-width": 3,
                "line-blur": 2,
                "line-opacity": intro.neonOn ? 1 : 0,
                "line-opacity-transition": { duration: INTRO.neonFadeMs, delay: 0 },
              }}
            />
            <Layer
              id="water-neon"
              type="line"
              source="osm"
              source-layer="water"
              paint={{
                "line-color": palette.carmineLight,
                "line-width": 1.5,
                "line-opacity": intro.neonOn ? 0.6 : 0,
                "line-opacity-transition": { duration: INTRO.neonFadeMs, delay: 0 },
              }}
            />
            <Camera
              ref={cam}
              initialViewState={{ center: target, zoom: 15 }}
              minZoom={MIN_ZOOM}
              maxZoom={MAX_ZOOM}
              maxBounds={OFFLINE_BOUNDS}
            />

            <NavLayers
              route={route?.coordinates ?? null}
              position={loc.position}
              lastKnown={loc.lastKnown}
              accuracyM={loc.accuracyM}
              quality={quality}
              isDark={isDark}
              routeShown={routeShown}
            />

            <HeadingArrow position={loc.position} />

            <Marker id="place" lngLat={target} anchor="bottom">
              <PulsingPin name={place.name} />
            </Marker>
          </Map>
        )}
        </View>
        )}

        {/* HUD overlay */}
        {!revealing && (
        <View
          pointerEvents={routeShown && !closing ? "box-none" : "none"}
          testID="map-hud"
          style={{ position: "absolute", inset: 0 }}
        >
          {/* Top row: close · GPS status · Map/Satellite */}
          <Animated.View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              top: insets.top + 12,
              left: 16,
              right: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              opacity: hudAnim.topOpacity,
              transform: [{ translateY: hudAnim.topY }],
            }}
          >
            <Pressable
              onPress={outro.close}
              hitSlop={12}
              accessibilityLabel="Close map"
              style={{
                ...hudSurface,
                width: 40,
                height: 40,
                borderRadius: radius.dot,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Feather name="x" size={20} color={t.text} />
            </Pressable>
            <View style={{ flex: 1, alignItems: "flex-start" }}>
              <GpsChip status={status} quality={quality} />
            </View>
            <View style={{ ...hudSurface, flexDirection: "row", borderRadius: radius.dot, padding: 3 }}>
              {(["map", "satellite"] as const).map((m) => {
                const on = shownMode === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => chooseMode(m)}
                    accessibilityState={{ selected: on }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: radius.dot,
                      backgroundColor: on ? t.accent : "transparent",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: fonts.semibold,
                        fontSize: 12,
                        color: on ? t.onAccent : t.textSecondary,
                      }}
                    >
                      {m === "map" ? "Map" : "Sat"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>

          {/* Under the GPS chip: where you are, then the tooltip */}
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: insets.top + 60,
              left: 64,
              right: 96,
              opacity: hudAnim.topOpacity,
              transform: [{ translateY: hudAnim.topY }],
            }}
          >
            {here && <HereLabel text={here} />}
            <GpsTip text={tip?.text ?? null} />
          </Animated.View>

          {/* Compass under the toggle */}
          <Animated.View
            style={{
              position: "absolute",
              top: insets.top + 64,
              right: 16,
              opacity: hudAnim.compassOpacity,
              transform: [{ scale: hudAnim.compassScale }],
            }}
          >
            <LiveCompass />
          </Animated.View>

          {/* Bottom: notice, attribution, floating card + recenter */}
          <Animated.View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              left: 16,
              right: 16,
              bottom: insets.bottom + 16,
              opacity: hudAnim.bottomOpacity,
              transform: [{ translateY: hudAnim.bottomY }],
            }}
          >
            {notice && (
              <View
                style={{
                  alignSelf: "center",
                  backgroundColor: t.text,
                  borderRadius: radius.dot,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  marginBottom: 10,
                }}
              >
                <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: t.background }}>
                  {notice}
                </Text>
              </View>
            )}
            <Text
              style={{
                alignSelf: "flex-end",
                marginBottom: 6,
                fontFamily: fonts.body,
                fontSize: 9,
                textAlign: "right",
                color: shownMode === "satellite" ? "#FFFFFF" : t.textTertiary,
                textShadowColor: shownMode === "satellite" ? "rgba(0,0,0,0.6)" : "transparent",
                textShadowRadius: 2,
              }}
            >
              {[OSM_ATTRIBUTION, BOUNDARY_ATTRIBUTION, ...(shownMode === "satellite" ? ESRI_ATTRIBUTION : [])].join("\n")}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
              <InfoCard
                title={place.name}
                line={cardLine}
                actions={
                  loc.status === "denied" ? (
                    loc.canAskAgain ? (
                      <CardButton label="Try again" icon="refresh-cw" onPress={loc.retry} />
                    ) : (
                      <CardButton
                        label="Open settings"
                        icon="settings"
                        onPress={() => Linking.openSettings().catch(() => {})}
                      />
                    )
                  ) : undefined
                }
              />
              <Pressable
                onPress={fit}
                accessibilityLabel="Recenter"
                style={{
                  ...hudSurface,
                  width: 48,
                  height: 48,
                  borderRadius: radius.dot,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Feather name="crosshair" size={20} color={t.accentOnSurface} />
              </Pressable>
            </View>
          </Animated.View>
        </View>
        )}

        {intro.phase !== "done" && !revealing && (
          <IntroScan
            wipe={intro.wipe}
            progress={intro.progress}
            negative={tilesUrl ? { tilesUrl, isDark, center: target } : null}
            onNegativeDrawn={() => setNegativeDrawn(true)}
          />
        )}

        {/* Closing: fades to black over everything, then away over the details page */}
        <Animated.View
          testID="map-black"
          pointerEvents={closing ? "auto" : "none"} // while closing, no pan or pinch fights the zoom
          style={[StyleSheet.absoluteFill, { backgroundColor: "#000", opacity: outro.black }]}
        />
      </View>
    </Modal>
  );
}

function CardButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: "refresh-cw" | "settings";
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: pressed ? t.accent : t.border,
        borderRadius: radius.md,
      })}
    >
      <Feather name={icon} size={15} color={t.accentOnSurface} />
      <Text style={[type.button, { color: t.text }]}>{label}</Text>
    </Pressable>
  );
}
