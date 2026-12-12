import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { LocationPicker } from "../components/LocationPicker";
import { ThemeProvider } from "../theme";

const maplibre = require("@maplibre/maplibre-react-native");

describe("LocationPicker", () => {
  it("a tap on the map picks that spot, with its town and street", async () => {
    maplibre.__setFeatures([{ type: "Feature", geometry: null, properties: { name: "Rizal Street", kind: "minor_road" } }]);
    const onPick = jest.fn();
    await render(<ThemeProvider><LocationPicker lat={null} lng={null} onPick={onPick} /></ThemeProvider>);
    const map = await screen.findByTestId("map");
    await act(async () => map.props.onPress({ nativeEvent: { lngLat: [124.7882, 10.3291], point: [100, 200] } }));
    await waitFor(() => expect(onPick).toHaveBeenCalledWith({ lat: 10.3291, lng: 124.7882, town: "Bato", street: "Rizal Street" }));
    expect(maplibre.__lastQuery()).toEqual([[[88, 188], [112, 212]], { layers: ["roads-major", "roads-minor"] }]);
  });

  it("zoomed out, a tap sets the pin and town but no street (roads are too far apart to tell)", async () => {
    maplibre.__setFeatures([{ type: "Feature", geometry: null, properties: { name: "Maharlika Highway", kind: "highway" } }]);
    maplibre.__setZoom(10);
    const onPick = jest.fn();
    await render(<ThemeProvider><LocationPicker lat={null} lng={null} onPick={onPick} /></ThemeProvider>);
    const map = await screen.findByTestId("map");
    await act(async () => map.props.onPress({ nativeEvent: { lngLat: [124.7882, 10.3291], point: [100, 200] } }));
    await waitFor(() => expect(onPick).toHaveBeenCalledWith({ lat: 10.3291, lng: 124.7882, town: "Bato", street: null }));
    maplibre.__setZoom(15);
  });

  it("shows the pin's coordinates under the map", async () => {
    await render(<ThemeProvider><LocationPicker lat={10.33} lng={124.79} onPick={jest.fn()} /></ThemeProvider>);
    expect(await screen.findByTestId("pin-details")).toHaveTextContent(/Lat 10\.3300 · Lng 124\.7900$/);
  });

  it("says to tap the map when there's no pin yet", async () => {
    await render(<ThemeProvider><LocationPicker lat={null} lng={null} onPick={jest.fn()} /></ThemeProvider>);
    expect(await screen.findByText("Tap the map to drop the pin.")).toBeTruthy();
  });

  it("tells the screen while a finger is on the map, so the page can stop scrolling", async () => {
    const onTouchingChange = jest.fn();
    await render(<ThemeProvider><LocationPicker lat={null} lng={null} onPick={jest.fn()} onTouchingChange={onTouchingChange} /></ThemeProvider>);
    const area = await screen.findByTestId("map-touch");
    await fireEvent(area, "touchStart");
    expect(onTouchingChange).toHaveBeenLastCalledWith(true);
    await fireEvent(area, "touchEnd");
    expect(onTouchingChange).toHaveBeenLastCalledWith(false);
    await fireEvent(area, "touchStart");
    await fireEvent(area, "touchCancel");
    expect(onTouchingChange).toHaveBeenLastCalledWith(false);
  });

  describe("NAV", () => {
    const show = async (lat: number | null = null, lng: number | null = null) => {
      await render(<ThemeProvider><LocationPicker lat={lat} lng={lng} onPick={jest.fn()} /></ThemeProvider>);
      await screen.findByTestId("map");
    };
    beforeEach(() => jest.clearAllMocks());

    it("one button opens and closes the zoom and move buttons", async () => {
      await show();
      expect(screen.queryByTestId("nav-zoom-in")).toBeNull();
      await fireEvent.press(screen.getByTestId("map-nav"));
      for (const id of ["nav-zoom-in", "nav-zoom-out", "nav-up", "nav-down", "nav-left", "nav-right"]) expect(screen.getByTestId(id)).toBeTruthy();
      await fireEvent.press(screen.getByTestId("map-nav"));
      expect(screen.queryByTestId("nav-zoom-in")).toBeNull();
    });

    it("zoom in steps one level", async () => {
      maplibre.__setZoom(15);
      await show();
      await fireEvent.press(screen.getByTestId("map-nav"));
      await act(async () => fireEvent.press(screen.getByTestId("nav-zoom-in")));
      await waitFor(() => expect(maplibre.__camera.zoomTo).toHaveBeenCalledWith(16, expect.anything()));
    });

    it("an arrow moves the map a third of the way", async () => {
      maplibre.__setBounds([124.7, 10.3, 124.9, 10.5]);
      await show();
      await fireEvent.press(screen.getByTestId("map-nav"));
      await act(async () => fireEvent.press(screen.getByTestId("nav-right")));
      await waitFor(() => expect(maplibre.__camera.easeTo).toHaveBeenCalled());
      const [lng, lat] = maplibre.__camera.easeTo.mock.calls[0][0].center;
      expect(lng).toBeCloseTo(124.8667, 3);
      expect(lat).toBeCloseTo(10.4, 3);
    });

    it("go to pin shows only when there is a pin, and goes there", async () => {
      await show();
      await fireEvent.press(screen.getByTestId("map-nav"));
      expect(screen.queryByTestId("nav-pin")).toBeNull();
    });

    it("go to pin flies to the pin", async () => {
      await show(10.33, 124.79);
      await fireEvent.press(screen.getByTestId("map-nav"));
      await fireEvent.press(screen.getByTestId("nav-pin"));
      expect(maplibre.__camera.easeTo).toHaveBeenCalledWith(expect.objectContaining({ center: [124.79, 10.33] }));
    });

    it("satellite switches the imagery on, map switches it off", async () => {
      await show();
      expect(screen.getByTestId("map").props.mapStyle.sources.esri).toBeUndefined();
      await fireEvent.press(screen.getByTestId("map-mode-satellite"));
      await waitFor(() => expect(screen.getByTestId("map").props.mapStyle.sources.esri).toBeDefined());
      await fireEvent.press(screen.getByTestId("map-mode-map"));
      await waitFor(() => expect(screen.getByTestId("map").props.mapStyle.sources.esri).toBeUndefined());
    });
  });

  describe("me", () => {
    const Location = require("expo-location");
    beforeEach(() => jest.clearAllMocks());

    it("with location allowed, the dot shows like E-Laag's and NAV can go to me", async () => {
      Location.requestForegroundPermissionsAsync.mockResolvedValueOnce({ status: "granted", granted: true });
      Location.watchPositionAsync.mockImplementationOnce(async (_o: unknown, cb: (l: unknown) => void) => {
        cb({ coords: { longitude: 124.8, latitude: 10.35, accuracy: 10 }, timestamp: Date.now() });
        return { remove: jest.fn() };
      });
      await render(<ThemeProvider><LocationPicker lat={null} lng={null} onPick={jest.fn()} /></ThemeProvider>);
      const dot = await screen.findByTestId("me-dot");
      expect(dot.props.paint).toEqual(expect.objectContaining({ "circle-color": "#F6F4F1", "circle-stroke-color": "#171717" }));
      expect(screen.getByTestId("me-glow").props.paint["circle-color"]).toBe("#3FB27F");
      await fireEvent.press(screen.getByTestId("map-nav"));
      await fireEvent.press(screen.getByTestId("nav-me"));
      expect(maplibre.__camera.easeTo).toHaveBeenCalledWith(expect.objectContaining({ center: [124.8, 10.35] }));
    });

    it("refused: no dot, no go-to-me, and a tap still pins the tapped spot", async () => {
      const onPick = jest.fn();
      await render(<ThemeProvider><LocationPicker lat={null} lng={null} onPick={onPick} /></ThemeProvider>);
      const map = await screen.findByTestId("map");
      await waitFor(() => expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalled());
      expect(screen.queryByTestId("me-dot")).toBeNull();
      await fireEvent.press(screen.getByTestId("map-nav"));
      expect(screen.queryByTestId("nav-me")).toBeNull();
      maplibre.__setFeatures([]);
      await act(async () => map.props.onPress({ nativeEvent: { lngLat: [124.7882, 10.3291], point: [10, 10] } }));
      await waitFor(() => expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ lat: 10.3291, lng: 124.7882 })));
    });
  });

  describe("full screen and pin details", () => {
    function Harness({ start = null }: { start?: { lat: number; lng: number } | null }) {
      const [p, setP] = require("react").useState(start);
      return (
        <LocationPicker
          lat={p?.lat ?? null}
          lng={p?.lng ?? null}
          onPick={(x: { lat: number; lng: number }) => {
            picks.push(x);
            setP(x);
          }}
        />
      );
    }
    let picks: unknown[] = [];
    beforeEach(() => {
      picks = [];
      maplibre.__setZoom(15);
    });

    it("expand opens the map full screen; a tap there pins; close goes back", async () => {
      await render(<ThemeProvider><Harness /></ThemeProvider>);
      await screen.findByTestId("map");
      await fireEvent.press(screen.getByTestId("map-expand"));
      expect(screen.getByTestId("map-fullscreen")).toBeTruthy();
      const maps = await screen.findAllByTestId("map");
      maplibre.__setFeatures([]);
      await act(async () => maps[maps.length - 1].props.onPress({ nativeEvent: { lngLat: [124.7882, 10.3291], point: [5, 5] } }));
      await waitFor(() => expect(picks).toHaveLength(1));
      await fireEvent.press(screen.getByTestId("map-close"));
      expect(screen.queryByTestId("map-fullscreen")).toBeNull();
    });

    it("after a tap, the town and street show with the coordinates", async () => {
      maplibre.__setFeatures([{ type: "Feature", geometry: null, properties: { name: "Rizal Street", kind: "minor_road" } }]);
      await render(<ThemeProvider><Harness /></ThemeProvider>);
      const map = await screen.findByTestId("map");
      await act(async () => map.props.onPress({ nativeEvent: { lngLat: [124.7882, 10.3291], point: [100, 200] } }));
      await waitFor(() => expect(screen.getByTestId("pin-details")).toHaveTextContent("Bato · Rizal Street · Lat 10.3291 · Lng 124.7882"));
    });

    it("a saved pin shows its town (worked out offline) before any tap", async () => {
      await render(<ThemeProvider><Harness start={{ lat: 10.3291, lng: 124.7882 }} /></ThemeProvider>);
      expect(await screen.findByTestId("pin-details")).toHaveTextContent("Bato · Lat 10.3291 · Lng 124.7882");
    });

    it("a pin outside any town shows only the coordinates", async () => {
      await render(<ThemeProvider><Harness start={{ lat: 10.2, lng: 124.5 }} /></ThemeProvider>);
      expect(await screen.findByTestId("pin-details")).toHaveTextContent(/^Lat 10\.2000 · Lng 124\.5000$/);
    });
  });

  it("opening full screen mid-touch never leaves the page locked", async () => {
    const onTouchingChange = jest.fn();
    await render(<ThemeProvider><LocationPicker lat={null} lng={null} onPick={jest.fn()} onTouchingChange={onTouchingChange} /></ThemeProvider>);
    await screen.findByTestId("map");
    await fireEvent(screen.getByTestId("map-touch"), "touchStart");
    await fireEvent.press(screen.getByTestId("map-expand")); // the finger lifts inside the full-screen map
    expect(onTouchingChange).toHaveBeenLastCalledWith(false);
  });

  it("the map's frame is dark from the start, so loading and errors read well", async () => {
    await render(<ThemeProvider><LocationPicker lat={null} lng={null} onPick={jest.fn()} /></ThemeProvider>);
    const { darkTheme } = require("../theme");
    expect(screen.getByTestId("map-touch")).toHaveStyle({ backgroundColor: darkTheme.background });
  });

  it("claims drags on the map so Android's page scroll can't take them", async () => {
    await render(<ThemeProvider><LocationPicker lat={null} lng={null} onPick={jest.fn()} /></ThemeProvider>);
    // The map view itself owns the touch (a plain frame owning it would swallow the drag on
    // Android). Returning true from the grant tells Android's scroll view not to intercept, and
    // refusing to hand over keeps it that way for the whole drag.
    const map = await screen.findByTestId("map");
    expect(map.props.onStartShouldSetResponder()).toBe(true);
    expect(map.props.onResponderGrant()).toBe(true);
    expect(map.props.onResponderTerminationRequest()).toBe(false);
    expect(screen.getByTestId("map-touch").props.onStartShouldSetResponder).toBeUndefined();
  });
});
