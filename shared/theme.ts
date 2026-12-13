// The Cazmire look as plain data: colours, fonts, text styles, shapes and motion timing.
// No imports, so both apps (and anything else) can use it. Each app wraps it in its own
// small ThemeProvider. Values are copied exactly from E-Laag's mobile/src/theme/brand.ts;
// a test keeps the two in step until E-Laag reads them from here (Step 2).

// ---------- Colors (Cazmire Creates guidelines) ----------
export const palette = {
  carbon: "#171717", // Carbon Black
  charcoal: "#525252", // Charcoal
  parchment: "#F6F4F1", // Parchment
  carmine: "#B72133", // Accent (swappable per project)
  carmineLight: "#E85A6A", // accent text/icons on dark backgrounds
  carmineDeep: "#991B2B", // pressed state
  inkSurface: "#242426", // dark tiles (cards look the same in both modes)
  sage: "#4F8A68", // matte green: Dev is online
  sageLight: "#6FA585", // the same green, lifted for dark backgrounds
};

export const lightTheme = {
  background: palette.parchment,
  surface: "#FFFFFF",
  text: palette.carbon,
  textSecondary: "rgba(23,23,23,0.65)",
  textTertiary: "rgba(23,23,23,0.55)", // lowest level allowed for real info
  textDecor: "rgba(23,23,23,0.30)", // placeholders and decoration only
  hairline: "rgba(23,23,23,0.10)",
  border: "rgba(23,23,23,0.15)",
  accent: palette.carmine,
  accentPressed: palette.carmineDeep,
  accentOnSurface: palette.carmine,
  online: palette.sage, // the "Dev is online" green
  onAccent: "#FFFFFF",
  open: "#3F6B4F",
  closed: palette.charcoal,
};

export const darkTheme: typeof lightTheme = {
  background: palette.carbon,
  surface: palette.inkSurface,
  text: palette.parchment,
  textSecondary: "rgba(246,244,241,0.70)",
  textTertiary: "rgba(246,244,241,0.55)",
  textDecor: "rgba(246,244,241,0.30)",
  hairline: "rgba(246,244,241,0.10)",
  border: "rgba(246,244,241,0.15)",
  accent: palette.carmine,
  accentPressed: palette.carmineDeep,
  accentOnSurface: palette.carmineLight,
  online: palette.sageLight,
  onAccent: "#FFFFFF",
  open: "#7FB08F",
  closed: "rgba(246,244,241,0.55)",
};

export type Theme = typeof lightTheme;

// ---------- Typography ----------
export const fonts = {
  body: "PlusJakartaSans_400Regular",
  medium: "PlusJakartaSans_500Medium",
  semibold: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",
  display: "LeagueGothic_400Regular",
  jpLight: "NotoSansJP_300Light",
};

// React Native letterSpacing is in px, not em
const em = (size: number, tracking: number) => size * tracking;

export const type = {
  pageTitle: { fontFamily: fonts.bold, fontSize: 34, letterSpacing: em(34, -0.04) },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 20, letterSpacing: em(20, -0.02) },
  headline: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 30, letterSpacing: em(24, -0.03) },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    letterSpacing: em(10, 0.25),
    textTransform: "uppercase" as const,
  },
  caption: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    letterSpacing: em(11, 0.15),
    textTransform: "uppercase" as const,
  },
  body: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 22, letterSpacing: 0.3 },
  bodySmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 20, letterSpacing: 0.3 },
  button: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    letterSpacing: em(11, 0.2),
    textTransform: "uppercase" as const,
  },
  display: {
    fontFamily: fonts.display,
    fontSize: 56,
    letterSpacing: 1,
    textTransform: "uppercase" as const,
  },
};

// ---------- Shape, spacing, motion ----------
export const radius = { sm: 6, md: 12, dot: 999 };
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 40, xxl: 64 };

// Portfolio easing: cubic-bezier(0.22, 1, 0.36, 1). Apps turn it into Easing.bezier(...).
export const easeBezier = [0.22, 1, 0.36, 1] as const;
export const motionTiming = { fast: 300, base: 650, stagger: 70 };
