import type { ReactElement, ReactNode } from "react";
import * as RN from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as phoneStore from "../phoneStore";
import * as capture from "../capture";
import * as theme from "../theme";
import { DayNightSwitch } from "../components/DayNightSwitch";
import { ThemeProvider } from "../theme";

describe("DayNightSwitch", () => {
  beforeEach(() => {
    jest.spyOn(RN, "useColorScheme").mockReturnValue("light");
    jest.spyOn(phoneStore, "readSetting").mockReturnValue(null);
    jest.spyOn(phoneStore, "writeSetting").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("shows the sun by day and the moon once switched to night", async () => {
    await render(<ThemeProvider><DayNightSwitch /></ThemeProvider>);
    const sw = screen.getByTestId("day-night");
    expect(sw.props.accessibilityRole).toBe("switch");
    expect(sw.props.accessibilityLabel).toBe("Night mode");
    expect(sw.props.accessibilityState).toEqual({ checked: false });
    expect(screen.getByTestId("sun")).toBeTruthy();
    await fireEvent.press(sw);
    await waitFor(() => expect(screen.getByTestId("day-night").props.accessibilityState).toEqual({ checked: true }));
    expect(screen.getByTestId("moon")).toBeTruthy();
  });

  it("hands its own centre to the theme, so the circle grows from the switch", async () => {
    const setDark = jest.fn();
    jest.spyOn(theme, "useThemeMode").mockReturnValue({ dark: false, setDark, toggle: (o?: capture.Point, top?: ReactNode) => setDark(true, o, top) });
    jest.spyOn(capture, "measureRect").mockResolvedValue({ x: 300, y: 40, width: 58, height: 30 });
    await render(<ThemeProvider><DayNightSwitch /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("day-night"));
    await waitFor(() => expect(setDark).toHaveBeenCalledWith(true, { x: 329, y: 55 }, expect.anything()));
  });

  it("hands the theme a live copy of itself, placed exactly over the switch", async () => {
    const toggle = jest.fn();
    jest.spyOn(theme, "useThemeMode").mockReturnValue({ dark: false, setDark: jest.fn(), toggle });
    jest.spyOn(capture, "measureRect").mockResolvedValue({ x: 300, y: 40, width: 58, height: 30 });
    await render(<ThemeProvider><DayNightSwitch /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("day-night"));
    await waitFor(() => expect(toggle).toHaveBeenCalled());
    const copy = toggle.mock.calls[0][1] as ReactElement;
    await render(<ThemeProvider>{copy}</ThemeProvider>);
    const floating = screen.getByTestId("day-night-floating");
    const style = Object.assign({}, ...[floating.props.style].flat(3));
    expect(style).toMatchObject({ position: "absolute", left: 300, top: 40, width: 58, height: 30 });
    // Only the copy: no second switch to tap, no second sun or moon to find.
    expect(screen.queryByTestId("day-night")).toBeNull();
    expect(screen.queryByTestId("sun")).toBeNull();
  });

  it("without a measurement it still switches, just without the copy", async () => {
    const toggle = jest.fn();
    jest.spyOn(theme, "useThemeMode").mockReturnValue({ dark: false, setDark: jest.fn(), toggle });
    jest.spyOn(capture, "measureRect").mockResolvedValue(undefined);
    await render(<ThemeProvider><DayNightSwitch /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("day-night"));
    await waitFor(() => expect(toggle).toHaveBeenCalledWith(undefined, undefined));
  });

  it("two quick taps count as two, ending back on day", async () => {
    const write = jest.mocked(phoneStore.writeSetting);
    await render(<ThemeProvider><DayNightSwitch /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("day-night"));
    await fireEvent.press(screen.getByTestId("day-night"));
    await waitFor(() => expect(write).toHaveBeenCalledTimes(2));
    expect(write).toHaveBeenLastCalledWith("elaag-dev-theme", "light");
  });
});
