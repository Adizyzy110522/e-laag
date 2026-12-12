import type { Place } from "./mock";
import type { Event } from "../../../shared/events";

// Downloads one photo into the phone's cache; resolves true when it worked.
export type Prefetch = (url: string) => Promise<boolean>;

// Saves every place and event photo (activity photos included) and the town logos onto the
// phone, each once and one at a time so a weak connection isn't swamped, and reports progress as it goes. A photo
// that fails is counted and skipped, never fatal.
export async function saveAllPhotos(
  places: Place[],
  prefetch: Prefetch,
  onProgress: (done: number, total: number) => void,
  events: Event[] = [],
  logos: string[] = [],
): Promise<{ saved: number; failed: number }> {
  const urls = [
    ...new Set([
      ...places.flatMap((p) => p.images),
      ...events.flatMap((e) => [...e.images, ...e.activities.flatMap((a) => (a.image ? [a.image] : []))]),
      ...logos,
    ]),
  ];
  let saved = 0;
  let failed = 0;
  for (const url of urls) {
    let ok = false;
    try {
      ok = await prefetch(url);
    } catch {
      ok = false;
    }
    if (ok) saved++;
    else failed++;
    onProgress(saved + failed, urls.length);
  }
  return { saved, failed };
}
