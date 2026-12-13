import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
// Each weight comes from its own folder: a font package's main entry would bundle every weight
import { PlusJakartaSans_400Regular } from "@expo-google-fonts/plus-jakarta-sans/400Regular";
import { PlusJakartaSans_500Medium } from "@expo-google-fonts/plus-jakarta-sans/500Medium";
import { PlusJakartaSans_600SemiBold } from "@expo-google-fonts/plus-jakarta-sans/600SemiBold";
import { PlusJakartaSans_700Bold } from "@expo-google-fonts/plus-jakarta-sans/700Bold";
import { LeagueGothic_400Regular } from "@expo-google-fonts/league-gothic/400Regular";
import { NotoSansJP_300Light } from "@expo-google-fonts/noto-sans-jp/300Light";
import { ThemeProvider, useTheme, useThemeMode } from "../src/theme/brand";
import { PlacesProvider } from "../src/data/places";
import { UpdatesProvider } from "../src/data/updates";
import { PresenceProvider } from "../src/data/presence";
import { NavigationTheme } from "../src/navigationTheme";

SplashScreen.preventAutoHideAsync();

function Shell() {
  const t = useTheme();
  const { isDark } = useThemeMode();
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      {/* The navigator and the phone's window share the theme colour, so pages never flash
          a lighter shade behind them as they fade */}
      <NavigationTheme>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: "fade",
            contentStyle: { backgroundColor: t.background },
          }}
        />
      </NavigationTheme>
    </>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    LeagueGothic_400Regular,
    NotoSansJP_300Light,
  });

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);
  if (!loaded) return null;

  return (
    <ThemeProvider>
      <PlacesProvider>
        {/* Whether Dev is online, heard from the check-ins and the live line */}
        <PresenceProvider>
          {/* Decides when to check for and download the owner's updates (Settings → Downloads) */}
          <UpdatesProvider>
            <Shell />
          </UpdatesProvider>
        </PresenceProvider>
      </PlacesProvider>
    </ThemeProvider>
  );
}
