import { createContext, ReactNode, useContext } from "react";
import { Easing, useColorScheme } from "react-native";
import { darkTheme, easeBezier, lightTheme, motionTiming, type Theme } from "../../shared/theme";

export { darkTheme, fonts, palette, radius, spacing, type } from "../../shared/theme";
export type { Theme } from "../../shared/theme";

// The Cazmire look, following the phone's light/dark setting (Dev has no settings screen).
const ThemeContext = createContext<Theme>(lightTheme);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const dark = useColorScheme() === "dark";
  return <ThemeContext.Provider value={dark ? darkTheme : lightTheme}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): Theme => useContext(ThemeContext);

// Same easing and timings as E-Laag.
export const motion = { ease: Easing.bezier(...easeBezier), ...motionTiming };
