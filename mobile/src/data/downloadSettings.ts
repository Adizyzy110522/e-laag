import { DEFAULT_DOWNLOADS, type DownloadSettings, type NetworkRule } from "./updatesLogic";

// Remembers the Downloads choices on the phone, next to the theme choice.
const KEY = "elaag-downloads";
const RULES: readonly NetworkRule[] = ["wifi", "mobile", "both"];

// Loaded only when first used, inside a try, so tests and odd platforms never touch native code.
const store = () => require("expo-sqlite/kv-store").default;

// A missing or broken saved copy gives the defaults; any part that doesn't make sense is fixed.
export function loadDownloadSettings(): DownloadSettings {
  try {
    const raw = store().getItemSync(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<Record<keyof DownloadSettings, unknown>>) : {};
    return {
      auto: typeof saved.auto === "boolean" ? saved.auto : DEFAULT_DOWNLOADS.auto,
      network: RULES.includes(saved.network as NetworkRule) ? (saved.network as NetworkRule) : DEFAULT_DOWNLOADS.network,
    };
  } catch {
    return DEFAULT_DOWNLOADS;
  }
}

export function saveDownloadSettings(s: DownloadSettings): void {
  try {
    store().setItemSync(KEY, JSON.stringify(s));
  } catch {
    // Not saving is fine: the choice lasts until the app closes.
  }
}
