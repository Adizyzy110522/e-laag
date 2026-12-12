# E-Laag reads places from the backend — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** E-Laag shows the backend's places, offline-first. That means a saved copy, a built-in
snapshot, a cheap version check, photos cached as viewed, an on-demand "download for offline", and
all 24 amenities.

**Architecture:**
- `services/places.ts` fetches the data version and the places.
- `data/places.tsx` (`PlacesProvider` / `usePlaces`) holds the current list. It starts from the
  saved kv-store copy or the built-in snapshot, and refreshes on open and on return to the front.
- Screens read `usePlaces()` instead of importing `mock.ts`.

**Tech Stack:** Expo SDK 58, `expo-sqlite/kv-store`, `expo-image` (disk cache), Jest + RNTL 14.

**Spec:** `mobile/docs/superpowers/specs/2026-12-12-main-reads-backend-design.md`

## Global Constraints

- **Backend routes** (unchanged): `GET /v1/version` returns `{version}`; `GET /v1/places` returns
  `{version, places}`. `API_URL` comes from `mobile/src/services/api.ts`.
- **kv-store key:** `elaag-places`, holding `{version, places}`.
- **Timeouts and checks:** about 10 s timeout on fetches. Refresh on return to the front only if the
  last check was 5 or more minutes ago. One refresh at a time. Failures are silent.
- **Fixed copy:**
  - deleted-place page: "This place is no longer on E-Laag.";
  - Settings progress: `Saving photos 12/40…`; when done: `Ready for offline`.
- **Separation:** `mobile/` may import `../shared` but never `../dev`. Add Metro `watchFolders` for
  `../shared`.
- **Home:** the carousel set is fixed when Home mounts. The Home choreography must not change.
- **Tests:** none under `mobile/app/`. Jest's data comes from `mock.ts` sample places, never the
  live snapshot.
- **Commits:** none unless the owner asks.

## Review Focus

1. **Corrupt saved copy, or a backend reply that isn't a place list:** the app keeps a working list
   and never crashes. Task 3 has a test.
2. **A refresh that fails halfway** (version fine, places time out): the app keeps the old list and
   the saved copy is unchanged. Task 3 has a test.
3. **Open place page, place deleted by an update:** the "no longer on E-Laag" message and Back.
   Task 4 has a test.
4. **A Dev amenity key E-Laag doesn't know:** it's skipped and nothing crashes. Task 1 has a test.
5. **Returning to the front within 5 minutes:** no new request. Task 3 has a test.

---

### Task 1: All 24 amenities from shared

**Files:**
- Modify: `mobile/metro.config.js` (`watchFolders: [path.resolve(__dirname, "../shared")]`),
  `mobile/src/data/catalog.ts`, and the place page's amenity list if it indexes the catalog directly.
- Test: `mobile/src/data/__tests__/catalog.test.ts`

**Interfaces:**
- `AmenityKey` is re-exported from `shared/places`.
- `amenityCatalog: Record<AmenityKey, {label, icon}>` is built from `AMENITY_LABELS` and
  `AMENITY_ICONS`.
- `knownAmenities(keys: string[]): AmenityKey[]` drops unknown keys.

- [ ] Tests:
  - the catalog has all 24 keys, with `beach` labelled "Beach access" and the icon `beach`;
  - `knownAmenities(["wifi","laser"])` returns `["wifi"]`.
- [ ] Run `cd mobile && npx jest src/data/__tests__/catalog.test.ts`. Expected: FAIL.
- [ ] Implement. The place page renders `knownAmenities(place.amenities)`.
- [ ] Run `cd mobile && npx jest && npx tsc --noEmit`. Expected: PASS.

### Task 2: Fetching and the built-in snapshot

**Files:**
- Create: `mobile/src/services/places.ts`, `mobile/scripts/snapshot-places.mjs`
  (`npm run snapshot`; writes `src/data/bundled-places.json`), `mobile/src/data/bundled-places.json`
  (generated now).
- Modify: `mobile/package.json` (script), `mobile/jest.setup` (map `bundled-places.json` to
  `{version: 0, places: mock places}`).
- Test: `mobile/src/services/__tests__/places.test.ts`

**Interfaces:**
- `fetchVersion(doFetch = fetch): Promise<number>`
- `fetchPlaces(doFetch = fetch): Promise<{version: number; places: Place[]}>`
- `isPlaceList(v: unknown): v is {version: number; places: Place[]}`. It checks that `version` is a
  number, `places` is an array, and every item has a string `id` and `name` and an `images` array.
- Both fetches abort after 10 s and throw on a non-2xx answer or a bad shape.

- [ ] Tests:
  - `fetchVersion` GETs `${API_URL}/v1/version` and returns the number;
  - `fetchPlaces` returns the list;
  - a 500 throws; a bad shape (`{places: "x"}`) throws;
  - a stalled fetch throws after 10 s (fake timers);
  - `isPlaceList` accepts the mock list and rejects `null`, `{}`, and an item without an id.
- [ ] Run, expect FAIL. Implement. Run, expect PASS.
- [ ] Run `npm run snapshot` against the live backend. Expected: `bundled-places.json` with the
  current version and 24 places.

### Task 3: PlacesProvider / usePlaces

**Files:**
- Create: `mobile/src/data/places.tsx`
- Modify: `mobile/app/_layout.tsx` (wrap in `<PlacesProvider>`)
- Test: `mobile/src/data/__tests__/places.test.tsx`

**Interfaces:**
- `PlacesProvider({children, store?, fetchers?, now?})`. The defaults are the real kv-store, the
  fetchers from Task 2, and `Date.now`.
- `usePlaces(): { places: Place[]; getPlace(id?: string): Place | undefined; version: number; refresh(force?: boolean): Promise<void> }`
  - With no provider, it falls back to the snapshot (so screens rendered alone in tests still work).
  - `refresh` resolves when done and never throws.
- Start-up:
  - a saved copy newer than or equal to the snapshot wins; otherwise the snapshot;
  - a corrupt copy is ignored;
  - then `refresh()`.
- Refresh: fetch the version. If it's newer, fetch the places, check them, save, then set state.
- `AppState` becoming `active` calls `refresh()` if 5 or more minutes have passed since the last
  check.

- [ ] Tests, with a fake store and fake fetchers:
  - starts from the snapshot when nothing is saved;
  - starts from a saved copy with a higher version;
  - ignores a saved copy that isn't JSON or isn't a place list;
  - a newer server version swaps in the new list and saves it;
  - the same version doesn't fetch places;
  - a `fetchPlaces` failure keeps the old list and the old saved copy;
  - two refreshes at once make one version request;
  - becoming active after 6 min refreshes, and after 2 min doesn't.
- [ ] Run, expect FAIL. Implement. Run `npx jest && npx tsc --noEmit`, expect PASS.

### Task 4: Screens read usePlaces

**Files:**
- Modify:
  - `mobile/app/index.tsx`: the carousel set is built once per mount with
    `useState(() => carouselItems(places))`; the live list reads `usePlaces().places`;
  - `src/components/home/SearchIndex.tsx`;
  - `app/area/[id].tsx`;
  - `app/place/[id].tsx`: the deleted-place state;
  - `app/report.tsx`.
- Modify: `src/data/mock.ts`. It keeps `places` only as sample fixtures for tests and the snapshot
  stand-in, with a comment saying so.
- Test: extend `src/__tests__/Home.test.tsx` and add `src/__tests__/PlaceGone.test.tsx`.

- [ ] Tests:
  - rendered inside a provider whose list lacks `matalom-1`, the place page for `matalom-1` shows
    "This place is no longer on E-Laag." and a Back button;
  - Home's search finds a place that exists only in the provider's list (e.g. "Kape Uno").
- [ ] Run, expect FAIL. Implement. Run `npx jest && npx tsc --noEmit`. Expected: PASS, with the
  existing Home and choreography tests unchanged and green.

### Task 5: Photo fallback tile

**Files:**
- Create: `mobile/src/components/PlacePhoto.tsx`. It's an `expo-image` with
  `cachePolicy="disk"`. On error it shows a theme-coloured tile with the place type's icon.
- Modify: the place page hero and gallery, the Carousel and the area list thumbnails, to use it
  where they show place photos.
- Test: `mobile/src/components/__tests__/PlacePhoto.test.tsx`

- [ ] Tests:
  - it renders an Image with `cachePolicy="disk"`;
  - after the image's `onError`, it shows the fallback (testID `photo-fallback`).
- [ ] Run, expect FAIL. Implement. Run `npx jest && npx tsc --noEmit`, expect PASS.

### Task 6: Settings "DOWNLOAD FOR OFFLINE"

**Files:**
- Modify: `mobile/app/settings.tsx`
- Create: `mobile/src/data/offline.ts`. `saveAllPhotos(places, prefetch, onProgress): Promise<{saved, failed}>`
  calls `Image.prefetch(url, "disk")` one at a time.
- Test: `mobile/src/data/__tests__/offline.test.ts` and `mobile/src/__tests__/Settings.test.tsx`

- [ ] Tests:
  - `saveAllPhotos` prefetches every unique photo, with progress `(1,n)…(n,n)`;
  - a failed photo counts as failed and the run goes on;
  - the Settings button calls `refresh(true)`, then shows `Saving photos 1/2…`, then
    `Ready for offline`.
- [ ] Run, expect FAIL. Implement. Run `npx jest && npx tsc --noEmit`, expect PASS.

### Task 7: Emulator walkthrough

- [ ] Reload E-Laag (its JS only, through the running Metro).
- [ ] In Dev, edit a place's name and delete another. Reopen E-Laag: the edit shows and the deleted
  place is gone.
- [ ] Turn on airplane mode and restart E-Laag: the places from the last download still show, a
  photo already seen shows, and one never seen shows the tile.
- [ ] Settings → DOWNLOAD FOR OFFLINE shows progress, then "Ready for offline".
- [ ] Put the test edits back in Dev. Report to the owner.
