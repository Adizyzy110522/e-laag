// Small settings kept on this phone (the theme choice, the owner's name). Reading and writing are
// instant, and a phone whose store doesn't work just gets null back and nothing saved.
const store = () => require("expo-sqlite/kv-store").default;

export function readSetting(key: string): string | null {
  try {
    return store().getItemSync(key) ?? null;
  } catch {
    return null;
  }
}

export function writeSetting(key: string, value: string): void {
  try {
    store().setItemSync(key, value);
  } catch {
    // Not saving is fine: the choice lasts until the app closes.
  }
}
