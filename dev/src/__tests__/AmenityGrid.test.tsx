import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AMENITY_KEYS, type AmenityKey } from "../../../shared/places";
import { AmenityGrid } from "../components/AmenityGrid";
import { ThemeProvider } from "../theme";

let latest: AmenityKey[] = [];
function Harness() {
  const [values, setValues] = useState<AmenityKey[]>(["wifi"]);
  latest = values;
  return <AmenityGrid values={values} onChange={setValues} />;
}

describe("AmenityGrid", () => {
  it("shows a tile for every amenity, marking the chosen ones", async () => {
    await render(<ThemeProvider><Harness /></ThemeProvider>);
    for (const k of AMENITY_KEYS) expect(screen.getByTestId(`amenity-${k}`)).toBeTruthy();
    expect(screen.getByTestId("amenity-wifi").props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId("amenity-pool").props.accessibilityState).toMatchObject({ selected: false });
    expect(screen.getByText("Beach access")).toBeTruthy();
  });

  it("tapping toggles an amenity on and off", async () => {
    await render(<ThemeProvider><Harness /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("amenity-beach"));
    expect(latest).toEqual(["wifi", "beach"]);
    await fireEvent.press(screen.getByTestId("amenity-wifi"));
    expect(latest).toEqual(["beach"]);
  });
});

describe("AmenityGrid labels", () => {
  it("are written in normal case with tight spacing, so long words fit a tile instead of breaking mid-word", async () => {
    const { StyleSheet } = require("react-native");
    await render(<ThemeProvider><Harness /></ThemeProvider>);
    const style = StyleSheet.flatten(screen.getByText("Restrooms").props.style);
    expect(style.textTransform ?? "none").toBe("none");
    expect(style.letterSpacing ?? 0).toBeLessThanOrEqual(0.3);
  });
});
