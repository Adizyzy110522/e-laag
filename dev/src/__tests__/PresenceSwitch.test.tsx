import * as RN from "react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as phoneStore from "../phoneStore";
import { ApiError } from "../api";
import { PresenceSwitch } from "../components/PresenceSwitch";
import { fakeApi, renderApp, resetKit, signedIn } from "./testkit";

const state = () => screen.getByTestId("presence-switch").props.accessibilityState;

describe("PresenceSwitch", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.spyOn(RN, "useColorScheme").mockReturnValue("light");
    jest.spyOn(phoneStore, "readSetting").mockReturnValue(null);
    jest.spyOn(phoneStore, "writeSetting").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  // A failed save is told in Android's small toast, not in text on the screen.
  const toast = () => jest.spyOn(RN.ToastAndroid, "show").mockImplementation(() => {});

  it("shows the stored state when it opens", async () => {
    fakeApi.getPresence.mockResolvedValue(true);
    await renderApp(<PresenceSwitch />);
    await waitFor(() => expect(state()).toEqual({ checked: true, disabled: false }));
    const sw = screen.getByTestId("presence-switch");
    expect(sw.props.accessibilityRole).toBe("switch");
    expect(sw.props.accessibilityLabel).toBe("Dev online");
    // Each word is drawn twice (on the track and on the thumb), so both are inside the pill.
    expect(screen.getAllByText("OFFLINE").length).toBeGreaterThan(0);
    expect(screen.getAllByText("ONLINE").length).toBeGreaterThan(0);
  });

  it("stays disabled when the state can't be read", async () => {
    fakeApi.getPresence.mockRejectedValue(new Error("offline"));
    await renderApp(<PresenceSwitch />);
    await waitFor(() => expect(fakeApi.getPresence).toHaveBeenCalled());
    expect(state()).toEqual({ checked: false, disabled: true });
    await fireEvent.press(screen.getByTestId("presence-switch"));
    expect(fakeApi.setPresence).not.toHaveBeenCalled();
  });

  it("flipping saves straight away", async () => {
    await renderApp(<PresenceSwitch />);
    await waitFor(() => expect(state().disabled).toBe(false));
    await fireEvent.press(screen.getByTestId("presence-switch"));
    expect(fakeApi.setPresence).toHaveBeenCalledWith(true);
    await waitFor(() => expect(state().checked).toBe(true));
  });

  it("a failed save slides back and says so", async () => {
    const show = toast();
    fakeApi.setPresence.mockRejectedValue(new ApiError("offline"));
    await renderApp(<PresenceSwitch />);
    await waitFor(() => expect(state().disabled).toBe(false));
    await fireEvent.press(screen.getByTestId("presence-switch"));
    await waitFor(() => expect(show).toHaveBeenCalledWith("No connection. Try again.", RN.ToastAndroid.SHORT));
    expect(state().checked).toBe(false);
    // Nothing is written under the switch any more.
    expect(screen.queryByTestId("presence-error")).toBeNull();
  });

  it.each([
    [new ApiError("not_found"), "The backend doesn't have the switch yet (not deployed)."],
    [new ApiError("unauthorized"), "Your sign-in expired. Sign in again."],
    [new ApiError("rate_limited"), "Too many tries. Wait a moment."],
    [new ApiError("server"), "The backend had a problem. Try again."],
    [new Error("boom"), "Something went wrong: boom"],
  ])("a failed save says what actually went wrong (%s)", async (err, text) => {
    const show = toast();
    fakeApi.setPresence.mockRejectedValue(err);
    await renderApp(<PresenceSwitch />);
    await waitFor(() => expect(state().disabled).toBe(false));
    await fireEvent.press(screen.getByTestId("presence-switch"));
    await waitFor(() => expect(show).toHaveBeenCalledWith(text, RN.ToastAndroid.SHORT));
  });

  it("a second tap during a save is ignored", async () => {
    let finish: (v: boolean) => void = () => {};
    fakeApi.setPresence.mockImplementation(() => new Promise<boolean>((r) => (finish = r)));
    await renderApp(<PresenceSwitch />);
    await waitFor(() => expect(state().disabled).toBe(false));
    await fireEvent.press(screen.getByTestId("presence-switch"));
    await fireEvent.press(screen.getByTestId("presence-switch"));
    expect(fakeApi.setPresence).toHaveBeenCalledTimes(1);
    await act(async () => finish(true));
    expect(state().checked).toBe(true);
  });
});
