import { isInstallId } from "../../../shared/stats";

// A random, anonymous ID for this copy of E-Laag, so Dev can count installs and who's using the
// app right now. It's made from nothing about the person, phone or place, just random digits.
const KEY = "elaag-install-id";

// Loaded only when first used, inside a try, so tests and odd platforms never touch native code.
const store = () => require("expo-sqlite/kv-store").default;

const hex = (n: number) => n.toString(16);

// A version 4 UUID: 32 random hex digits, with the "4" and the variant digit in their fixed places.
export function newInstallId(random: () => number = Math.random): string {
  const d = Array.from({ length: 32 }, () => hex(Math.floor(random() * 16)));
  d[12] = "4";
  d[16] = hex(8 + Math.floor(random() * 4));
  const s = d.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

// Remembered for the session, so the phone's store is read once, and so a phone whose store
// doesn't work still sends one steady ID until the app closes.
let current: string | null = null;

export function getInstallId(): string {
  if (current) return current;
  try {
    const saved = store().getItemSync(KEY);
    if (isInstallId(saved)) return (current = saved);
    const fresh = newInstallId();
    store().setItemSync(KEY, fresh);
    return (current = fresh);
  } catch {
    return (current = newInstallId());
  }
}
