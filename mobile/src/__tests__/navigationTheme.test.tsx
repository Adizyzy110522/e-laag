import { Pressable, Text } from "react-native";
import * as RN from "react-native";
import * as SystemUI from "expo-system-ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { NavigationTheme, navigationThemeFor } from "../navigationTheme";
import { darkTheme, lightTheme, ThemeProvider, useThemeMode } from "../theme/brand";

jest.mock("expo-system-ui", () => ({ setBackgroundColorAsync: jest.fn(async () => {}) }));
jest.mock("../theme/themeStorage", () => ({
  loadThemeMode: jest.fn(async () => null),
  saveThemeMode: jest.fn(async () => {}),
}));

function Probe() {
  const { setMode } = useThemeMode();
  return (
    <>
      <Text testID="probe">here</Text>
      <Pressable testID="go-dark" onPress={() => setMode("dark")} />
    </>
  );
}

const setBg = jest.mocked(SystemUI.setBackgroundColorAsync);

describe("navigationThemeFor", () => {
  it("gives the navigator E-Laag's day colours", () => {
    const n = navigationThemeFor(lightTheme);
    expect(n.dark).toBe(false);
    expect(n.colors.background).toBe("#F6F4F1");
    expect(n.colors.card).toBe("#F6F4F1");
    expect(n.colors.text).toBe(lightTheme.text);
  });

  it("gives the navigator E-Laag's night colours, not its own light grey", () => {
    const n = navigationThemeFor(darkTheme);
    expect(n.dark).toBe(true);
    expect(n.colors.background).toBe("#171717");
    expect(n.colors.card).toBe("#171717");
  });
});

describe("NavigationTheme", () => {
  beforeEach(() => {
    jest.spyOn(RN, "useColorScheme").mockReturnValue("light");
    setBg.mockClear();
    setBg.mockImplementation(async () => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("keeps the phone's window in the theme colour, following a switch to night", async () => {
    await render(<ThemeProvider><NavigationTheme><Probe /></NavigationTheme></ThemeProvider>);
    await waitFor(() => expect(setBg).toHaveBeenLastCalledWith("#F6F4F1"));
    await fireEvent.press(screen.getByTestId("go-dark"));
    await waitFor(() => expect(setBg).toHaveBeenLastCalledWith("#171717"));
  });

  it("doesn't mind if the window colour can't be set", async () => {
    setBg.mockRejectedValue(new Error("not supported"));
    await render(<ThemeProvider><NavigationTheme><Probe /></NavigationTheme></ThemeProvider>);
    expect(screen.getByTestId("probe")).toBeTruthy();
  });
});
