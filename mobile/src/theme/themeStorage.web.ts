import type { ThemeMode } from "./brand";

// Web version of themeStorage: the browser's localStorage instead of SQLite. Keeping SQLite out
// of the web bundle matters, because its web worker can't be bundled here, and localStorage is
// synchronous, so the first screen still opens in the saved theme.
const KEY = "theme-mode";
const MODES: readonly ThemeMode[] = ["system", "light", "dark"];

export function loadThemeMode(): ThemeMode {
  try {
    const saved = globalThis.localStorage?.getItem(KEY) as ThemeMode | null;
    return saved && MODES.includes(saved) ? saved : "system";
  } catch {
    return "system";
  }
}

export function saveThemeMode(mode: ThemeMode): void {
  try {
    globalThis.localStorage?.setItem(KEY, mode);
  } catch {
    // Private browsing or a full quota: the app keeps the choice until the tab closes.
  }
}
