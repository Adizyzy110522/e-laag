import { Text } from "react-native";
import * as RN from "react-native";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider, useTheme } from "../theme";

// Prints the background colour the theme hands out.
function Probe() {
  return <Text testID="bg">{useTheme().background}</Text>;
}

describe("ThemeProvider", () => {
  afterEach(() => jest.restoreAllMocks());

  it("a dark phone gets the dark theme", async () => {
    jest.spyOn(RN, "useColorScheme").mockReturnValue("dark");
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId("bg")).toHaveTextContent("#171717");
  });

  it("a light phone gets the light theme", async () => {
    jest.spyOn(RN, "useColorScheme").mockReturnValue("light");
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId("bg")).toHaveTextContent("#F6F4F1");
  });
});
