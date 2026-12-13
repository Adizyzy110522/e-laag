import { useEffect, type ReactNode } from "react";
import { DarkTheme, DefaultTheme, ThemeProvider as NavThemeProvider } from "expo-router";
import * as SystemUI from "expo-system-ui";
import { darkTheme, useTheme, type Theme } from "./theme/brand";

export type NavTheme = typeof DefaultTheme;

// React Navigation's colours, taken from E-Laag's: what shows behind pages while they cross-fade
// is Parchment by day and Carbon at night, never the navigator's own light grey.
export function navigationThemeFor(t: Theme): NavTheme {
  const base = t.background === darkTheme.background ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: { ...base.colors, background: t.background, card: t.background, text: t.text, border: t.border, primary: t.accent },
  };
}

// Gives the navigator E-Laag's colours and keeps the phone's window behind the app the same
// colour, so nothing blinks in a lighter shade when pages change at night.
export function NavigationTheme({ children }: { children: ReactNode }) {
  const t = useTheme();
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(t.background).catch(() => {
      // Some phones can't set it; the pages still have their own colour.
    });
  }, [t.background]);
  return <NavThemeProvider value={navigationThemeFor(t)}>{children}</NavThemeProvider>;
}
