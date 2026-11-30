import type { ThemeMode } from "./brand";

// Remembers the System / Light / Dark choice on the device, so it survives reloads and restarts.
const KEY = "theme-mode";
const MODES: readonly ThemeMode[] = ["system", "light", "dark"];

// The store is loaded only when it's first used, inside a try, so importing the theme never
// touches native code (tests and platforms without SQLite just fall back to "system").
const store = () => require("expo-sqlite/kv-store").default;

export function loadThemeMode(): ThemeMode {
  try {
    const saved = store().getItemSync(KEY);
    return MODES.includes(saved) ? saved : "system";
  } catch {
    return "system";
  }
}

export function saveThemeMode(mode: ThemeMode): void {
  try {
    store().setItemSync(KEY, mode);
  } catch {
    // Not being able to save is fine: the app keeps the choice until it closes.
  }
}
