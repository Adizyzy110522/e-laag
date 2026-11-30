import { useMemo, useRef, useState } from "react";
import { Animated, StyleSheet, useWindowDimensions, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Camera, Map } from "@maplibre/maplibre-react-native";
import { palette, useThemeMode } from "../../theme/brand";
import { buildNegativeStyle, negativeColors } from "../../map/style";
import type { LngLat } from "../../map/geo";

const BAND = 280;
const AnimatedGradient = Animated.createAnimatedComponent(LinearGradient);

export type NegativeMap = { tilesUrl: string; isDark: boolean; center: LngLat };

/**
 * The opening scan. One carmine band, two passes:
 * - wipe up (`wipe` 0 → 1): the band rises from below the screen; under it
 *   (everything it has passed) a *negative* copy of the map shows, while the
 *   details page above it stays visible;
 * - scan down (`progress` 0 → 1): the band comes back down; the negative map
 *   stays below it, and the real map (behind this overlay) shows above it.
 *
 * The band's centre line is `edge`; the negative map sits in a box whose top
 * is that line, clamped to the screen (inner view moved back up so the map
 * itself stays put). It renders into a TextureView, which, unlike the default
 * SurfaceView, can be clipped and moved. Until it has drawn (or with no tile
 * URL yet), the box shows the inverted land colour instead. It absorbs touches
 * (so the map below can't be dragged) but has no tap action.
 */
export function IntroScan({
  wipe,
  progress,
  negative,
  onNegativeDrawn,
}: {
  wipe: Animated.Value;
  progress: Animated.Value;
  negative: NegativeMap | null;
  /** The negative map has drawn: the scan down can start without it popping in. */
  onNegativeDrawn?: () => void;
}) {
  const { isDark } = useThemeMode();
  const { height } = useWindowDimensions();
  const [negDrawn, setNegDrawn] = useState(false);
  const [coverGone, setCoverGone] = useState(false);
  const coverOpacity = useRef(new Animated.Value(1)).current;

  const { edge, top, back } = useMemo(() => {
    const e = Animated.add(
      wipe.interpolate({ inputRange: [0, 1], outputRange: [height + BAND / 2, -BAND / 2] }),
      progress.interpolate({ inputRange: [0, 1], outputRange: [0, height + BAND] }),
    );
    const tp = e.interpolate({ inputRange: [0, height], outputRange: [0, height], extrapolate: "clamp" });
    return { edge: e, top: tp, back: Animated.multiply(tp, -1) };
  }, [wipe, progress, height]);

  const style = useMemo(
    () => (negative ? buildNegativeStyle({ tilesUrl: negative.tilesUrl, isDark: negative.isDark }) : null),
    [negative?.tilesUrl, negative?.isDark], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const land = negativeColors(negative?.isDark ?? isDark).land;

  return (
    // Absorbs touches (no handler, so no skip): the map underneath can't be dragged mid-scan.
    <View testID="intro-scan" pointerEvents="auto" style={StyleSheet.absoluteFill}>
      {/* below the band: the negative map (or its land colour until drawn) */}
      <Animated.View
        testID="intro-negative"
        pointerEvents="none"
        style={{ position: "absolute", left: 0, right: 0, top: 0, height, overflow: "hidden", transform: [{ translateY: top }] }}
      >
        <Animated.View style={{ height, transform: [{ translateY: back }] }}>
          {negative && style && (
            <Map
              testID="intro-negative-map"
              androidView="texture"
              style={{ flex: 1 }}
              mapStyle={style}
              attribution={false}
              logo={false}
              compass={false}
              touchZoom={false}
              touchPitch={false}
              touchRotate={false}
              dragPan={false}
              onDidFinishRenderingMapFully={() => {
                setNegDrawn(true);
                onNegativeDrawn?.();
                // if it arrives mid-wipe, fade it in rather than pop
                Animated.timing(coverOpacity, { toValue: 0, duration: 300, useNativeDriver: true }).start(
                  ({ finished }) => finished && setCoverGone(true),
                );
              }}
            >
              <Camera initialViewState={{ center: negative.center, zoom: 15 }} />
            </Map>
          )}
          {!(negative && negDrawn && coverGone) && (
            <Animated.View
              testID="intro-cover"
              style={[StyleSheet.absoluteFill, { backgroundColor: land, opacity: negDrawn ? coverOpacity : 1 }]}
            />
          )}
        </Animated.View>
      </Animated.View>

      {/* the band, centred on the edge: soft edges, white-hot core */}
      <AnimatedGradient
        testID="intro-band"
        pointerEvents="none"
        colors={[
          "transparent",
          palette.carmine + "22",
          palette.carmine + "66",
          palette.carmineLight + "CC",
          "rgba(255,255,255,0.9)",
          palette.carmineLight + "CC",
          palette.carmine + "55",
          "transparent",
        ]}
        locations={[0, 0.18, 0.34, 0.46, 0.5, 0.56, 0.72, 1]}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: -BAND / 2,
          height: BAND,
          transform: [{ translateY: edge }],
        }}
      />
    </View>
  );
}
