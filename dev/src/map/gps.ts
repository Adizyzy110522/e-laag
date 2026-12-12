import { palette } from "../../../shared/theme";

// How trustworthy the phone's position is right now. A copy of E-Laag's rules (the two apps
// don't share code outside shared/), so the "me" dot glows the same in both.

export type GpsQuality = "good" | "unstable" | "low" | "none";

const GOOD_ACCURACY_M = 20;
const UNSTABLE_ACCURACY_M = 50;
const FRESH_MS = 5_000;
const STALE_MS = 15_000;

export const GPS_GREEN = "#3FB27F";
export const GPS_YELLOW = "#E8B931";

/** Judged by accuracy and by how old the last fix is (so it fades when fixes stop coming). */
export function gpsQuality(accuracyM: number | null, lastFixAt: number | null, now: number): GpsQuality {
  if (lastFixAt === null) return "none";
  const age = now - lastFixAt;
  const acc = accuracyM ?? UNSTABLE_ACCURACY_M; // unknown accuracy is never "good"
  if (acc > UNSTABLE_ACCURACY_M || age > STALE_MS) return "low";
  if (acc > GOOD_ACCURACY_M || age >= FRESH_MS) return "unstable";
  return "good";
}

/** The glow around the dot. Dev's map is always dark, so low quality uses the light Carmine. */
export function gpsColor(q: GpsQuality): string {
  switch (q) {
    case "good":
      return GPS_GREEN;
    case "unstable":
      return GPS_YELLOW;
    case "low":
      return palette.carmineLight;
    default:
      return palette.charcoal;
  }
}
