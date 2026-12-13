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
    jest.spyOn(theme, "useThemeMode").mockReturnValue({ dark: false, setDark, toggle: (o?: capture.Point) => setDark(true, o) });
    jest.spyOn(capture, "measureCentre").mockResolvedValue({ x: 300, y: 40 });
    await render(<ThemeProvider><DayNightSwitch /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("day-night"));
    await waitFor(() => expect(setDark).toHaveBeenCalledWith(true, { x: 300, y: 40 }));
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
