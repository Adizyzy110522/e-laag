import { act, render, screen, waitFor } from "@testing-library/react-native";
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
    expect(await screen.findByText("Lat 10.3300 · Lng 124.7900")).toBeTruthy();
  });

  it("says to tap the map when there's no pin yet", async () => {
    await render(<ThemeProvider><LocationPicker lat={null} lng={null} onPick={jest.fn()} /></ThemeProvider>);
    expect(await screen.findByText("Tap the map to drop the pin.")).toBeTruthy();
  });
});
