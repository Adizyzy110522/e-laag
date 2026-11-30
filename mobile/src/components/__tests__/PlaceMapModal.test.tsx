import { useFakeTiming } from "../../../test/fakeTiming";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Linking, StyleSheet } from "react-native";
import { PlaceMapModal } from "../PlaceMapModal";

// --- MapLibre stand-ins: render children, expose camera calls and map props ---
const mockCamera = { fitBounds: jest.fn(), flyTo: jest.fn(), zoomTo: jest.fn() };
const mockMapRef = { getZoom: jest.fn() };
let mockMapProps: Record<string, unknown> = {};
let mockNegMapProps: Record<string, unknown> | null = null;
let mockCameraProps: Record<string, unknown> = {};
let mockLayers: Record<string, any>[] = [];
let mockSources: Record<string, string> = {};
jest.mock("@maplibre/maplibre-react-native", () => {
  const React = require("react");
  const Pass = ({ children }: { children?: unknown }) => children ?? null;
  const SourceCtx = React.createContext(null);
  return {
    Map: React.forwardRef((props: Record<string, unknown> & { children?: unknown }, ref: unknown) => {
      if (props.testID === "intro-negative-map") mockNegMapProps = props;
      else mockMapProps = props;
      React.useImperativeHandle(ref, () => mockMapRef);
      return props.children;
    }),
    Camera: React.forwardRef((p: Record<string, unknown>, ref: unknown) => {
      if (p.maxBounds) mockCameraProps = p; // the real map's camera (the intro's negative copy has none)
      React.useImperativeHandle(ref, () => mockCamera);
      return null;
    }),
    GeoJSONSource: ({ id, data, children }: { id: string; data: string; children?: unknown }) => {
      mockSources[id] = data;
      return React.createElement(SourceCtx.Provider, { value: id }, children);
    },
    Layer: (p: Record<string, unknown>) => {
      mockLayers.push({ ...p, _source: React.useContext(SourceCtx) ?? p.source });
      return null;
    },
    Images: () => null,
    Marker: Pass,
  };
});
jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("../../map/tiles", () => ({
  getOfflineTilesUrl: () => Promise.resolve("pmtiles://test"),
}));
jest.mock("../../map/preload", () => ({ configureMapCache: jest.fn() }));
let mockGlyphs: () => Promise<string> = () => Promise.resolve("file:///g/{fontstack}/{range}.pbf");
jest.mock("../../map/glyphs", () => ({ getGlyphsUrl: () => mockGlyphs(), LABEL_FONT: "NotoSansMedium" }));
let mockHeading: { heading: number | null } = { heading: null };
let mockAngle: unknown = null;
jest.mock("../../map/useHeading", () => ({
  useHeading: () => {
    mockAngle ??= new (require("react-native").Animated.Value)(0);
    (mockAngle as { setValue: (v: number) => void }).setValue(mockHeading.heading ?? 0);
    return { ...mockHeading, angle: mockAngle };
  },
}));
let mockRoute: { coordinates: [number, number][]; distanceM: number; byRoad: boolean; fail?: "noRoad" | "noConnection" } | null = null;
jest.mock("../../map/useRoute", () => ({
  useRoute: (from: [number, number] | null, to: [number, number]) =>
    mockRoute ?? (from ? { coordinates: [from, to], distanceM: 1000, byRoad: false } : null),
}));
jest.mock("expo-network", () => ({
  useNetworkState: () => ({ isConnected: true, isInternetReachable: true }),
}));

type Loc = {
  status: "idle" | "locating" | "ready" | "denied";
  position: [number, number] | null;
  accuracyM: number | null;
  lastFixAt: number | null;
  canAskAgain: boolean;
  retry: () => void;
  lastKnown?: [number, number] | null;
};
let mockLoc: Loc;
jest.mock("../../map/useUserLocation", () => ({ useUserLocation: () => mockLoc }));

const place = { name: "Test Falls", location: { lat: 10.35, lng: 124.79 } };
const flush = () => act(async () => {});
const finishStyle = () =>
  act(async () => (mockMapProps.onDidFinishLoadingStyle as () => void)());
const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
// The intro can't be skipped: let it play out (wipe up, at most 1.5 s wait, scan, HUD).
const finishIntro = () => advance(4000);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  useFakeTiming();
  mockMapRef.getZoom.mockResolvedValue(15);
  mockMapProps = {};
  mockNegMapProps = null;
  mockCameraProps = {};
  mockLayers = [];
  mockSources = {};
  mockHeading = { heading: null };
  mockRoute = null;
  mockLoc = { status: "locating", position: null, accuracyM: null, lastFixAt: null, canAskAgain: true, retry: jest.fn() };
});

test("first fix waits for the map style and the intro before framing both pins", async () => {
  mockLoc = { ...mockLoc, status: "ready", position: [124.75, 10.37], accuracyM: 10, lastFixAt: Date.now() };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(mockCamera.fitBounds).not.toHaveBeenCalled();
  await finishStyle();
  expect(mockCamera.fitBounds).not.toHaveBeenCalled(); // the negative copy must keep the same view
  await finishIntro();
  expect(mockCamera.fitBounds).toHaveBeenCalledTimes(1);
  expect(mockCamera.fitBounds.mock.calls[0][0]).toEqual([124.75, 10.35, 124.79, 10.37]);
});

test("at the place: zooms to street level instead of fitting a zero-size box", async () => {
  mockLoc = { ...mockLoc, status: "ready", position: [124.7900, 10.3501], accuracyM: 10, lastFixAt: Date.now() };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  await finishStyle();
  await finishIntro();
  expect(mockCamera.fitBounds).not.toHaveBeenCalled();
  expect(mockCamera.flyTo).toHaveBeenCalledWith(
    expect.objectContaining({ center: [124.79, 10.35], zoom: 17 }),
  );
  expect(screen.getByText("You're here")).toBeTruthy();
});

test("denied but can ask again: Try again retries", async () => {
  mockLoc = { ...mockLoc, status: "denied" };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(screen.getByText("Turn on location to see how far you are")).toBeTruthy();
  await finishIntro(); // the HUD (and its card) only takes taps once the intro is over
  await fireEvent.press(screen.getByText("Try again"));
  expect(mockLoc.retry).toHaveBeenCalledTimes(1);
});

test("permanently denied: button opens system settings", async () => {
  mockLoc = { ...mockLoc, status: "denied", canAskAgain: false };
  const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(screen.queryByText("Try again")).toBeNull();
  await finishIntro();
  await fireEvent.press(screen.getByText("Open settings"));
  expect(openSettings).toHaveBeenCalledTimes(1);
});

test("locating: card says it is finding the user", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(screen.getByText("Finding your location…")).toBeTruthy();
});

const layerIds = () => mockLayers.map((l) => l.id as string);

test("floating card replaces the bottom bar", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(screen.queryByText("Directions")).toBeNull();
  expect(screen.getAllByText("Test Falls").length).toBeGreaterThan(0);
});

test("HUD shows SEARCHING before the first fix", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(screen.getByText("GPS · SEARCHING")).toBeTruthy();
});

test("HUD shows FAILED when denied", async () => {
  mockLoc = { ...mockLoc, status: "denied" };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(screen.getByText("GPS · FAILED TO LOCATE")).toBeTruthy();
});

test("HUD shows LOCATED with a good fresh fix", async () => {
  mockLoc = { ...mockLoc, status: "ready", position: [124.75, 10.37], accuracyM: 8, lastFixAt: Date.now() };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(screen.getByText("GPS · LOCATED")).toBeTruthy();
});

test("map style carries the label font when it loaded", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  const style = mockMapProps.mapStyle as { glyphs?: string; layers: { id: string }[] };
  expect(style.glyphs).toBe("file:///g/{fontstack}/{range}.pbf");
  expect(style.layers.some((l) => l.id === "places-towns")).toBe(true);
});

test("if the label font fails, the map still shows (without labels)", async () => {
  mockGlyphs = () => Promise.reject(new Error("copy failed"));
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  const style = mockMapProps.mapStyle as { glyphs?: string; layers: { id: string }[] };
  expect(style).toBeTruthy();
  expect(style.glyphs).toBeUndefined();
  expect(style.layers.some((l) => l.id === "places-towns")).toBe(false);
  mockGlyphs = () => Promise.resolve("file:///g/{fontstack}/{range}.pbf");
});

test("camera is limited to the offline area", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(mockCameraProps).toMatchObject({
    maxBounds: [124.0, 9.9, 126.1, 12.65],
    minZoom: 7,
    maxZoom: 18,
  });
});

test("route is solid with a glow under the core", async () => {
  mockLoc = { ...mockLoc, status: "ready", position: [124.75, 10.37], accuracyM: 10, lastFixAt: Date.now() };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  const ids = layerIds();
  expect(ids).toContain("route-glow");
  expect(ids.lastIndexOf("route-glow")).toBeLessThan(ids.lastIndexOf("route-core"));
  for (const l of mockLayers.filter((x) => String(x.id).startsWith("route"))) {
    expect(l.paint?.["line-dasharray"]).toBeUndefined();
  }
});

test("heading arrow hidden until a heading is known", async () => {
  mockLoc = { ...mockLoc, status: "ready", position: [124.75, 10.37], accuracyM: 10, lastFixAt: Date.now() };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(screen.queryByTestId("heading-arrow")).toBeNull();
  expect(layerIds()).toContain("user-glow");
  expect(screen.getByText("--°")).toBeTruthy();
});

test("heading arrow: a separate chevron that turns with the phone's top edge", async () => {
  mockHeading = { heading: 90 };
  mockLoc = { ...mockLoc, status: "ready", position: [124.75, 10.37], accuracyM: 10, lastFixAt: Date.now() };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  const arrow = screen.getByTestId("heading-arrow");
  expect(arrow.props.style.transform).toEqual([{ rotate: "90deg" }]);
  expect(layerIds()).not.toContain("user-heading"); // no longer a map symbol
});

test("map stays north-up (no rotate or tilt gestures), so the arrow needs no bearing math", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(mockMapProps).toMatchObject({ touchRotate: false, touchPitch: false });
});

test("card shows the road distance when routed by road", async () => {
  mockLoc = { ...mockLoc, status: "ready", position: [124.75, 10.37], accuracyM: 10, lastFixAt: Date.now() };
  mockRoute = { coordinates: [[124.75, 10.37], [124.77, 10.36], [124.79, 10.35]], distanceM: 3100, byRoad: true };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(screen.getByText(/^3.1 km by road · southeast ↘$/)).toBeTruthy();
});

test("card says straight line when no road is nearby", async () => {
  mockLoc = { ...mockLoc, status: "ready", position: [124.75, 10.37], accuracyM: 10, lastFixAt: Date.now() };
  mockRoute = { coordinates: [[124.75, 10.37], [124.79, 10.35]], distanceM: 4900, byRoad: false };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(screen.getByText("4.9 km · No road nearby · straight line")).toBeTruthy();
});

test("card says when the place has no road connection (e.g. an island)", async () => {
  mockLoc = { ...mockLoc, status: "ready", position: [124.75, 10.37], accuracyM: 10, lastFixAt: Date.now() };
  mockRoute = { coordinates: [[124.75, 10.37], [124.79, 10.35]], distanceM: 4900, byRoad: false, fail: "noConnection" };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(screen.getByText("4.9 km · No road connection · straight line")).toBeTruthy();
});

afterEach(() => {
  jest.useRealTimers();
});

test("opens without a slide, over the details page", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  const modal = screen.getByTestId("place-map-modal");
  expect(modal.props.transparent).toBe(true);
  expect(modal.props.animationType).toBe("none");
});

test("the intro plays out on its own and leaves the HUD", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  await finishIntro();
  expect(screen.queryByTestId("intro-scan")).toBeNull();
  expect(screen.getByTestId("map-hud")).toBeTruthy();
});

test("the real map is parked off-screen during the wipe up, in place after", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  const left = () => StyleSheet.flatten(screen.getByTestId("real-map").props.style).left;
  expect(left()).toBeGreaterThan(0);
  await finishStyle();
  await advance(900);
  expect(left()).toBe(0);
});

test("back arrow: HUD out, zoom in, black, then onClose", async () => {
  const onClose = jest.fn();
  await render(<PlaceMapModal visible onClose={onClose} place={place} />);
  await flush();
  await finishStyle();
  await finishIntro();
  await fireEvent.press(screen.getByLabelText("Close map"));
  await flush();
  expect(onClose).not.toHaveBeenCalled();
  await advance(300);
  await flush();
  expect(mockCamera.zoomTo).toHaveBeenCalledWith(15.8, { duration: 700 });
  await advance(1100);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("hardware back runs the same close", async () => {
  const onClose = jest.fn();
  await render(<PlaceMapModal visible onClose={onClose} place={place} />);
  await flush();
  await finishIntro();
  await act(async () => screen.getByTestId("place-map-modal").props.onRequestClose());
  await advance(1400);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("back mid-intro stops the intro and closes", async () => {
  const onClose = jest.fn();
  await render(<PlaceMapModal visible onClose={onClose} place={place} />);
  await flush();
  await advance(400);
  await act(async () => screen.getByTestId("place-map-modal").props.onRequestClose());
  await advance(1100);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("back mid wipe-up keeps the real map parked (it never pops in over the details page)", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  await advance(400);
  await act(async () => screen.getByTestId("place-map-modal").props.onRequestClose());
  await advance(500);
  expect(StyleSheet.flatten(screen.getByTestId("real-map").props.style).left).toBeGreaterThan(0);
});

test("the hidden HUD can't be tapped until the intro is over, nor while closing", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  await advance(400);
  expect(screen.getByTestId("map-hud").props.pointerEvents).toBe("none");
  await finishIntro();
  expect(screen.getByTestId("map-hud").props.pointerEvents).toBe("box-none");
  await act(async () => screen.getByTestId("place-map-modal").props.onRequestClose());
  await flush();
  expect(screen.getByTestId("map-hud").props.pointerEvents).toBe("none");
});

test("while closing, touches can't reach the map (no pan or pinch fighting the zoom)", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  await finishIntro();
  expect(screen.getByTestId("map-black").props.pointerEvents).toBe("none");
  await act(async () => screen.getByTestId("place-map-modal").props.onRequestClose());
  await flush();
  expect(screen.getByTestId("map-black").props.pointerEvents).toBe("auto");
});

test("closing still finishes if getZoom throws right away", async () => {
  mockMapRef.getZoom.mockImplementation(() => {
    throw new Error("no native handle");
  });
  const onClose = jest.fn();
  await render(<PlaceMapModal visible onClose={onClose} place={place} />);
  await flush();
  await finishIntro();
  await act(async () => screen.getByTestId("place-map-modal").props.onRequestClose());
  await advance(1400);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("closing still finishes if getZoom fails", async () => {
  mockMapRef.getZoom.mockRejectedValue(new Error("not ready"));
  const onClose = jest.fn();
  await render(<PlaceMapModal visible onClose={onClose} place={place} />);
  await flush();
  await finishIntro();
  await act(async () => screen.getByTestId("place-map-modal").props.onRequestClose());
  await advance(1400);
  expect(mockCamera.zoomTo).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("at reveal only the black overlay remains", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  await finishIntro();
  await act(async () => screen.getByTestId("place-map-modal").props.onRequestClose());
  await advance(1000);
  expect(screen.queryByTestId("real-map")).toBeNull();
  expect(screen.queryByTestId("map-hud")).toBeNull();
  expect(screen.getByTestId("map-black")).toBeTruthy();
});

test("neon road layer is on during the intro", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  const neon = mockLayers.filter((l) => l.id === "roads-neon").at(-1);
  expect(neon?.paint?.["line-opacity"]).toBe(1);
  await finishIntro();
  const after = mockLayers.filter((l) => l.id === "roads-neon").at(-1);
  expect(after?.paint?.["line-opacity"]).toBe(0);
});

test("route and user marker share one source, route drawn underneath", async () => {
  mockLoc = { ...mockLoc, status: "ready", position: [124.75, 10.37], accuracyM: 10, lastFixAt: Date.now() };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  const last = (id: string) => mockLayers.filter((l) => l.id === id).at(-1)!;
  expect(last("route-core")._source).toBe(last("user-dot")._source);
  const ids = mockLayers.map((l) => l.id);
  expect(ids.lastIndexOf("route-core")).toBeLessThan(ids.lastIndexOf("user-dot"));
  expect(ids.lastIndexOf("route-glow")).toBeLessThan(ids.lastIndexOf("user-glow"));
});

test("before the first fix, the phone's last known position shows as a dim dot", async () => {
  mockLoc = { ...mockLoc, lastKnown: [124.7, 10.2] };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  const nav = JSON.parse(mockSources.nav);
  expect(nav.features).toContainEqual(
    expect.objectContaining({ properties: { kind: "lastKnown" }, geometry: { type: "Point", coordinates: [124.7, 10.2] } }),
  );
  const dim = mockLayers.filter((l) => l.id === "user-last-known").at(-1)!;
  expect(dim.paint["circle-opacity"]).toBeLessThan(0.6);
  // the live dot's layers don't draw it
  expect(JSON.stringify(mockLayers.filter((l) => l.id === "user-dot").at(-1)!.filter)).toContain("user");
});

test("once there's a live fix, the last-known dot goes away", async () => {
  mockLoc = { ...mockLoc, status: "ready", position: [124.75, 10.37], accuracyM: 10, lastFixAt: Date.now(), lastKnown: [124.7, 10.2] };
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  const nav = JSON.parse(mockSources.nav);
  expect(nav.features.some((f: { properties: { kind?: string } }) => f.properties.kind === "lastKnown")).toBe(false);
});

describe("GPS tooltip", () => {
  const good = () => ({ ...mockLoc, status: "ready" as const, position: [124.75, 10.37] as [number, number], accuracyM: 8, lastFixAt: Date.now() });
  const weak = () => ({ ...good(), accuracyM: 80 });

  test("not shown during the intro", async () => {
    mockLoc = good();
    await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
    await flush();
    expect(screen.queryByText("Nadetect na ka, dawg")).toBeNull();
  });

  test("after the intro: 'detected' when the signal is good, then it goes away", async () => {
    jest.useFakeTimers();
    try {
      mockLoc = good();
      await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
      await finishIntro();
      expect(screen.getByText("Nadetect na ka, dawg")).toBeTruthy();
      await act(async () => {
        jest.advanceTimersByTime(3100); // shown for 3 s...
      });
      await act(async () => {
        jest.advanceTimersByTime(1000); // ...then fades out
      });
      expect(screen.queryByText("Nadetect na ka, dawg")).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test("signal turns weak: 'move somewhere open'", async () => {
    mockLoc = good();
    const ui = await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
    await finishIntro();
    mockLoc = weak();
    await ui.rerender(<PlaceMapModal visible onClose={() => {}} place={place} />);
    expect(screen.getByText("Balhin ug laing lugar nga hawan bai")).toBeTruthy();
  });
});

test("intro: a negative copy of the map sits under the scan, centred where the real map starts", async () => {
  await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
  await flush();
  expect(mockNegMapProps).not.toBeNull();
  expect(mockNegMapProps!.androidView).toBe("texture");
  expect(mockCameraProps.initialViewState).toEqual({ center: [124.79, 10.35], zoom: 15 });
  await finishIntro();
  expect(screen.queryByTestId("intro-negative-map")).toBeNull();
});

describe("'You are in' label", () => {
  test("names the town and province where the GPS puts you", async () => {
    mockLoc = { ...mockLoc, status: "ready", position: [124.7488, 10.3735], accuracyM: 8, lastFixAt: Date.now() };
    await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
    await flush();
    expect(screen.getByText("You are in Hilongos, Leyte")).toBeTruthy();
  });

  test("hidden until there's a fix", async () => {
    await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
    await flush();
    expect(screen.queryByText(/^You are/)).toBeNull();
  });

  test("outside every town: says you're outside Region 8", async () => {
    mockLoc = { ...mockLoc, status: "ready", position: [120.98, 14.6], accuracyM: 8, lastFixAt: Date.now() };
    await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
    await flush();
    expect(screen.getByText("You are outside Region 8")).toBeTruthy();
  });

  test("the boundary data is credited", async () => {
    await render(<PlaceMapModal visible onClose={() => {}} place={place} />);
    await flush();
    expect(screen.getByText(/geoBoundaries/)).toBeTruthy();
  });
});
