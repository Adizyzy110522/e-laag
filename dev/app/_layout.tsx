import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { useColorScheme } from "react-native";
// Each weight comes from its own folder: the package's main entry would bundle every weight
import { PlusJakartaSans_400Regular } from "@expo-google-fonts/plus-jakarta-sans/400Regular";
import { PlusJakartaSans_500Medium } from "@expo-google-fonts/plus-jakarta-sans/500Medium";
import { PlusJakartaSans_600SemiBold } from "@expo-google-fonts/plus-jakarta-sans/600SemiBold";
import { PlusJakartaSans_700Bold } from "@expo-google-fonts/plus-jakarta-sans/700Bold";
import { AuthGate } from "../src/AuthGate";
import { SessionProvider } from "../src/session";
import { ThemeProvider, useTheme } from "../src/theme";

SplashScreen.preventAutoHideAsync();

function Shell() {
  const t = useTheme();
  const dark = useColorScheme() === "dark";
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <AuthGate>
        <Stack screenOptions={{ headerShown: false, animation: "fade", contentStyle: { backgroundColor: t.background } }} />
      </AuthGate>
    </>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);
  if (!loaded) return null;

  return (
    <ThemeProvider>
      <SessionProvider>
        <Shell />
      </SessionProvider>
    </ThemeProvider>
  );
}
