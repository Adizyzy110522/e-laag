import { act, render, screen } from "@testing-library/react-native";
import { Animated, Dimensions, StyleSheet } from "react-native";
import { IntroScan } from "../IntroScan";
import { negativeColors } from "../../../map/style";

let mockNegProps: Record<string, any> = {};
jest.mock("@maplibre/maplibre-react-native", () => {
  const React = require("react");
  return {
    Map: (p: Record<string, unknown> & { children?: unknown }) => {
      mockNegProps = p;
      return React.createElement("View", { testID: p.testID }, p.children);
    },
    Camera: () => null,
  };
});

const negative = { tilesUrl: "pmtiles://t", isDark: true, center: [124.79, 10.35] as [number, number] };
const H = Dimensions.get("window").height;

const scan = (wipe: number, progress: number, neg: typeof negative | null = negative, onDrawn?: () => void) =>
  render(
    <IntroScan
      wipe={new Animated.Value(wipe)}
      progress={new Animated.Value(progress)}
      negative={neg}
      onNegativeDrawn={onDrawn}
    />,
  );

const translateY = (id: string) => {
  const t = StyleSheet.flatten(screen.getByTestId(id).props.style).transform as { translateY: number }[];
  return t[0].translateY;
};

test("scan band doesn't rely on blending with the map (RN isolates it from the map on Android)", async () => {
  await scan(0, 0, null);
  const style = StyleSheet.flatten(screen.getByTestId("intro-band").props.style);
  expect(style.mixBlendMode).toBeUndefined();
});

test("the band is wide (280 px) with a soft many-stop gradient", async () => {
  await scan(0, 0, null);
  const band = screen.getByTestId("intro-band");
  expect(StyleSheet.flatten(band.props.style).height).toBe(280);
  expect(band.props.colors.length).toBeGreaterThanOrEqual(7);
});

test("below the band: a negative copy of the map, non-interactive, in a clippable view", async () => {
  await scan(0, 0);
  expect(screen.getByTestId("intro-negative-map")).toBeTruthy();
  expect(mockNegProps.androidView).toBe("texture"); // a SurfaceView can't be clipped or moved
  expect(mockNegProps.mapStyle.layers.some((l: { id: string }) => l.id === "roads")).toBe(true);
  expect(screen.getByTestId("intro-negative").props.pointerEvents).toBe("none");
});

test("before opening, nothing covers the details page", async () => {
  await scan(0, 0);
  expect(translateY("intro-negative")).toBe(H);
  expect(translateY("intro-band")).toBeGreaterThanOrEqual(H);
});

test("mid wipe-up: the inverted map shows below the band only", async () => {
  await scan(0.5, 0);
  const top = translateY("intro-negative");
  expect(top).toBe(translateY("intro-band"));
  expect(top).toBeGreaterThan(0);
  expect(top).toBeLessThan(H);
});

test("filled: the inverted map covers the screen and the band is off the top", async () => {
  await scan(1, 0);
  expect(translateY("intro-negative")).toBe(0);
  expect(translateY("intro-band")).toBe(-140);
});

test("scan down: the inverted map stays below the band", async () => {
  await scan(1, 0.5);
  const top = translateY("intro-negative");
  expect(top).toBe(translateY("intro-band"));
  expect(top).toBeGreaterThan(0);
  expect(top).toBeLessThan(H);
});

test("after the scan, the band has left the bottom and nothing is covered", async () => {
  await scan(1, 1);
  expect(translateY("intro-negative")).toBe(H);
  expect(translateY("intro-band")).toBeGreaterThanOrEqual(H);
});

test("until drawn, the area below the band is the inverted land colour", async () => {
  await scan(0.5, 0);
  const cover = StyleSheet.flatten(screen.getByTestId("intro-cover").props.style);
  expect(cover.backgroundColor).toBe(negativeColors(true).land);
});

test("a cover hides the negative map until it has drawn, then fades away (no blink)", async () => {
  jest.useFakeTimers(); // deterministic: real timers let the 300 ms fade finish early on a slow run
  try {
    await scan(0.5, 0);
    expect(screen.getByTestId("intro-cover")).toBeTruthy();
    await act(async () => mockNegProps.onDidFinishRenderingMapFully());
    expect(screen.getByTestId("intro-cover")).toBeTruthy(); // not dropped at once: it fades
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(screen.queryByTestId("intro-cover")).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

test("it absorbs touches (the map below can't be dragged mid-scan) but doesn't skip", async () => {
  await scan(0.5, 0);
  expect(screen.getByTestId("intro-scan").props.pointerEvents).toBe("auto");
  expect(screen.getByTestId("intro-scan").props.onPress).toBeUndefined();
});

test("without the negative map (not loaded yet), the cover alone sweeps", async () => {
  await scan(0.5, 0, null);
  expect(screen.queryByTestId("intro-negative-map")).toBeNull();
  expect(screen.getByTestId("intro-cover")).toBeTruthy();
});

test("tells the screen when the negative map has drawn (the scan waits for both maps)", async () => {
  const onDrawn = jest.fn();
  await scan(0, 0, negative, onDrawn);
  expect(onDrawn).not.toHaveBeenCalled();
  await act(async () => mockNegProps.onDidFinishRenderingMapFully());
  expect(onDrawn).toHaveBeenCalledTimes(1);
});
