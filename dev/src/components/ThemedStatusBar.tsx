import { StatusBar } from "expo-status-bar";
import { darkTheme, useTheme } from "../theme";

// The clock and battery icons at the top follow the colours on screen (day or night as chosen
// with Home's switch), not the phone's own setting, so they never vanish into the background.
export function ThemedStatusBar() {
  const dark = useTheme().background === darkTheme.background;
  return <StatusBar style={dark ? "light" : "dark"} />;
}
