import { Pressable, Text } from "react-native";
import * as RN from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as phoneStore from "../phoneStore";
import { ThemeProvider, useTheme, useThemeMode } from "../theme";

// Prints the background colour the theme hands out, with buttons to pick day or night.
function Probe() {
  const { setDark } = useThemeMode();
  return (
    <>
      <Text testID="bg">{useTheme().background}</Text>
      <Pressable testID="go-dark" onPress={() => setDark(true)} />
      <Pressable testID="go-light" onPress={() => setDark(false)} />
    </>
  );
}

const DARK = "#171717";
const LIGHT = "#F6F4F1";
const phone = (scheme: "light" | "dark") => jest.spyOn(RN, "useColorScheme").mockReturnValue(scheme);
const saved = (value: string | null) => jest.spyOn(phoneStore, "readSetting").mockReturnValue(value);

describe("ThemeProvider", () => {
  afterEach(() => jest.restoreAllMocks());

  it("a dark phone gets the dark theme", async () => {
    phone("dark");
    saved(null);
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId("bg")).toHaveTextContent(DARK);
  });

  it("a light phone gets the light theme", async () => {
    phone("light");
    saved(null);
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId("bg")).toHaveTextContent(LIGHT);
  });

  it("a saved night choice wins over a light phone from the first frame", async () => {
    phone("light");
    saved("dark");
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId("bg")).toHaveTextContent(DARK);
  });

  it("an odd saved value follows a dark phone", async () => {
    phone("dark");
    saved("sideways");
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId("bg")).toHaveTextContent(DARK);
  });

  it("an odd saved value follows a light phone", async () => {
    phone("light");
    saved("sideways");
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId("bg")).toHaveTextContent(LIGHT);
  });

  it("follows the phone when the store can't be read", async () => {
    phone("light");
    jest.spyOn(phoneStore, "readSetting").mockImplementation(() => {
      throw new Error("no storage");
    });
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId("bg")).toHaveTextContent(LIGHT);
  });

  it("switching to night fades over and remembers the choice", async () => {
    phone("light");
    saved(null);
    const write = jest.spyOn(phoneStore, "writeSetting").mockImplementation(() => {});
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("go-dark"));
    await waitFor(() => expect(screen.getByTestId("bg")).toHaveTextContent(DARK));
    expect(write).toHaveBeenCalledWith("elaag-dev-theme", "dark");
  });

  it("two quick taps end on the last one, with no overlay left", async () => {
    phone("light");
    saved(null);
    jest.spyOn(phoneStore, "writeSetting").mockImplementation(() => {});
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("go-dark"));
    await fireEvent.press(screen.getByTestId("go-light"));
    await waitFor(() => expect(screen.getByTestId("bg")).toHaveTextContent(LIGHT));
    await waitFor(() => expect(screen.queryByTestId("theme-reveal-old")).toBeNull());
    expect(screen.queryByTestId("theme-fade")).toBeNull();
    expect(screen.getByTestId("bg")).toHaveTextContent(LIGHT);
  });
});
