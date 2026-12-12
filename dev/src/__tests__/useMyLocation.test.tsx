import { Text } from "react-native";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import * as Location from "expo-location";
import { useMyLocation } from "../map/useMyLocation";

const loc = jest.mocked(Location) as unknown as jest.Mocked<typeof Location> & { __remove: jest.Mock };
let sendFix: (l: unknown) => void = () => {};

function Probe({ active = true }: { active?: boolean }) {
  const me = useMyLocation(active);
  return <Text testID="me">{JSON.stringify(me)}</Text>;
}
const read = () => JSON.parse(screen.getByTestId("me").props.children);

describe("useMyLocation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    loc.watchPositionAsync.mockImplementation(async (_o, cb) => {
      sendFix = cb as (l: unknown) => void;
      return { remove: loc.__remove } as never;
    });
  });

  it("allowed: the last known spot first, then live fixes", async () => {
    loc.requestForegroundPermissionsAsync.mockResolvedValueOnce({ status: "granted", granted: true } as never);
    loc.getLastKnownPositionAsync.mockResolvedValueOnce({ coords: { longitude: 124.78, latitude: 10.32 } } as never);
    await render(<Probe />);
    await waitFor(() => expect(read().lastKnown).toEqual([124.78, 10.32]));
    await waitFor(() => expect(loc.watchPositionAsync).toHaveBeenCalled());
    await act(async () => sendFix({ coords: { longitude: 124.79, latitude: 10.33, accuracy: 12 }, timestamp: 5000 }));
    expect(read()).toEqual(expect.objectContaining({ position: [124.79, 10.33], accuracyM: 12, lastFixAt: 5000 }));
  });

  it("watches the way E-Laag does: its most precise mode, a fix every second", async () => {
    loc.requestForegroundPermissionsAsync.mockResolvedValueOnce({ status: "granted", granted: true } as never);
    await render(<Probe />);
    await waitFor(() => expect(loc.watchPositionAsync).toHaveBeenCalled());
    expect(loc.watchPositionAsync.mock.calls[0][0]).toEqual({
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: 1000,
      distanceInterval: 0,
    });
  });

  it("with Wi-Fi and cell location off, asks Android once to turn it on (as E-Laag does)", async () => {
    loc.requestForegroundPermissionsAsync.mockResolvedValueOnce({ status: "granted", granted: true } as never);
    loc.getProviderStatusAsync.mockResolvedValueOnce({ networkAvailable: false } as never);
    await render(<Probe />);
    await waitFor(() => expect(loc.enableNetworkProviderAsync).toHaveBeenCalledTimes(1));
  });

  it("with it already on, doesn't ask", async () => {
    loc.requestForegroundPermissionsAsync.mockResolvedValueOnce({ status: "granted", granted: true } as never);
    await render(<Probe />);
    await waitFor(() => expect(loc.watchPositionAsync).toHaveBeenCalled());
    await act(async () => {});
    expect(loc.enableNetworkProviderAsync).not.toHaveBeenCalled();
  });

  it("refused: nothing at all, and no watching", async () => {
    await render(<Probe />);
    await waitFor(() => expect(loc.requestForegroundPermissionsAsync).toHaveBeenCalled());
    expect(read()).toEqual({ position: null, lastKnown: null, accuracyM: null, lastFixAt: null });
    expect(loc.watchPositionAsync).not.toHaveBeenCalled();
  });

  it("stops watching when the map goes away", async () => {
    loc.requestForegroundPermissionsAsync.mockResolvedValueOnce({ status: "granted", granted: true } as never);
    const view = await render(<Probe />);
    await waitFor(() => expect(loc.watchPositionAsync).toHaveBeenCalled());
    await act(async () => {}); // let the subscription arrive
    await view.unmount();
    expect(loc.__remove).toHaveBeenCalled();
  });

  it("inactive: never asks", async () => {
    await render(<Probe active={false} />);
    expect(loc.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });
});
