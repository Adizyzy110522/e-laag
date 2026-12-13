import { Pressable, Text } from "react-native";
import * as RN from "react-native";
import * as SystemUI from "expo-system-ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { darkTheme, lightTheme } from "../../../shared/theme";
import * as phoneStore from "../phoneStore";
import { NavigationTheme, navigationThemeFor } from "../navigationTheme";
import { ThemeProvider, useThemeMode } from "../theme";

function Probe() {
  const { setDark } = useThemeMode();
  return (
    <>
      <Text testID="probe">here</Text>
      <Pressable testID="go-dark" onPress={() => setDark(true)} />
    </>
  );
}

const setBg = jest.mocked(SystemUI.setBackgroundColorAsync);

describe("navigationThemeFor", () => {
  it("gives the navigator Dev's day colours", () => {
    const n = navigationThemeFor(lightTheme);
    expect(n.dark).toBe(false);
    expect(n.colors.background).toBe("#F6F4F1");
    expect(n.colors.card).toBe("#F6F4F1");
    expect(n.colors.primary).toBe(lightTheme.accent);
    expect(n.colors.text).toBe(lightTheme.text);
  });

  it("gives the navigator Dev's night colours", () => {
    const n = navigationThemeFor(darkTheme);
    expect(n.dark).toBe(true);
    expect(n.colors.background).toBe("#171717");
    expect(n.colors.card).toBe("#171717");
  });
});

describe("NavigationTheme", () => {
  beforeEach(() => {
    jest.spyOn(RN, "useColorScheme").mockReturnValue("light");
    jest.spyOn(phoneStore, "readSetting").mockReturnValue(null);
    jest.spyOn(phoneStore, "writeSetting").mockImplementation(() => {});
    setBg.mockClear();
    setBg.mockImplementation(async () => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("keeps the phone's window in Dev's colour, following the switch", async () => {
    await render(<ThemeProvider><NavigationTheme><Probe /></NavigationTheme></ThemeProvider>);
    expect(setBg).toHaveBeenLastCalledWith("#F6F4F1");
    await fireEvent.press(screen.getByTestId("go-dark"));
    await waitFor(() => expect(setBg).toHaveBeenLastCalledWith("#171717"));
  });

  it("doesn't mind if the window colour can't be set", async () => {
    setBg.mockRejectedValue(new Error("not supported"));
    await render(<ThemeProvider><NavigationTheme><Probe /></NavigationTheme></ThemeProvider>);
    expect(screen.getByTestId("probe")).toBeTruthy();
  });

  it("fills the app's outer wrapper with the theme background", async () => {
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    const painted: string[] = [];
    for (let n = screen.getByTestId("probe").parent; n; n = n.parent) {
      const st = n.props?.style;
      const flat = Array.isArray(st) ? Object.assign({}, ...st.flat()) : st;
      if (flat?.backgroundColor) painted.push(flat.backgroundColor);
    }
    expect(painted).toContain("#F6F4F1");
  });
});
