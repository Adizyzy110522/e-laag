import * as RN from "react-native";
import { render, screen } from "@testing-library/react-native";
import * as phoneStore from "../phoneStore";
import { ThemedStatusBar } from "../components/ThemedStatusBar";
import { ThemeProvider } from "../theme";

// The real status bar draws nothing in tests; this stand-in shows the style it was given.
jest.mock("expo-status-bar", () => {
  const { Text } = require("react-native");
  return { StatusBar: ({ style }: { style: string }) => <Text testID="status-bar">{style}</Text> };
});

describe("ThemedStatusBar", () => {
  afterEach(() => jest.restoreAllMocks());

  it("uses light icons when night is chosen on a light phone", async () => {
    jest.spyOn(RN, "useColorScheme").mockReturnValue("light");
    jest.spyOn(phoneStore, "readSetting").mockReturnValue("dark");
    await render(<ThemeProvider><ThemedStatusBar /></ThemeProvider>);
    expect(screen.getByTestId("status-bar")).toHaveTextContent("light");
  });

  it("uses dark icons when day is chosen on a dark phone", async () => {
    jest.spyOn(RN, "useColorScheme").mockReturnValue("dark");
    jest.spyOn(phoneStore, "readSetting").mockReturnValue("light");
    await render(<ThemeProvider><ThemedStatusBar /></ThemeProvider>);
    expect(screen.getByTestId("status-bar")).toHaveTextContent("dark");
  });
});
