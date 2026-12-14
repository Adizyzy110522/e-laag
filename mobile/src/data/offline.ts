import type { Place } from "./mock";
import type { Event } from "../../../shared/events";

// Downloads one photo into the phone's cache; resolves true when it worked.
export type Prefetch = (url: string) => Promise<boolean>;

// The longest one photo may take. A download cut off by a network drop can hang forever
// without failing; past this it counts as failed, so it can't hold up every later download.
export const PHOTO_TIMEOUT_MS = 30_000;

// Resolves like the promise, or with `fallback` once the time limit passes, whichever is first.
function withinLimit<T>(work: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), PHOTO_TIMEOUT_MS);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

// Every photo E-Laag can save for offline use: place and event photos (activity photos
// included) and the given town logos, each listed once.
export function photoUrls(places: Place[], events: Event[] = [], logos: string[] = []): string[] {
  return [
    ...new Set([
      ...places.flatMap((p) => p.images),
      ...events.flatMap((e) => [...e.images, ...e.activities.flatMap((a) => (a.image ? [a.image] : []))]),
      ...logos,
    ]),
  ];
}

export type SaveOptions = {
  /** True when the photo is already on the phone, so it isn't downloaded again. */
  isSaved?: (url: string) => Promise<boolean>;
  /** Photos to leave out this time (for example ones that already failed this session). */
  skip?: ReadonlySet<string>;
  /** Asked before each photo; false stops the run (say the phone dropped off Wi-Fi). */
  keepGoing?: () => boolean;
  /** Told how many photos are left to save, before the first one starts. */
  onStart?: (total: number) => void;
};

// Saves the photos onto the phone, one at a time so a weak connection isn't swamped, and reports
// progress as it goes. Photos already saved or skipped aren't counted. A photo that fails (or
// takes longer than the time limit) is counted and listed, never fatal.
export async function saveAllPhotos(
  places: Place[],
  prefetch: Prefetch,
  onProgress: (done: number, total: number) => void,
  events: Event[] = [],
  logos: string[] = [],
  opts: SaveOptions = {},
): Promise<{ saved: number; failed: number; failedUrls: string[]; stopped: boolean }> {
  const todo: string[] = [];
  for (const url of photoUrls(places, events, logos)) {
    if (opts.skip?.has(url)) continue;
    let have = false;
    try {
      have = opts.isSaved ? await withinLimit(opts.isSaved(url), false) : false;
    } catch {
      have = false;
    }
    if (!have) todo.push(url);
  }
  opts.onStart?.(todo.length);
  let saved = 0;
  const failedUrls: string[] = [];
  for (const url of todo) {
    if (opts.keepGoing && !opts.keepGoing()) return { saved, failed: failedUrls.length, failedUrls, stopped: true };
    let ok = false;
    try {
      ok = await withinLimit(prefetch(url), false);
    } catch {
      ok = false;
    }
    if (ok) saved++;
    else failedUrls.push(url);
    onProgress(saved + failedUrls.length, todo.length);
  }
  return { saved, failed: failedUrls.length, failedUrls, stopped: false };
}
