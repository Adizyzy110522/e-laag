# E-laag: Dev — Home, Municipalities, Inquiries, richer editor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give E-laag: Dev a card-based home, municipality and inquiry screens, and an editor with a map pin, clock-picked hours, an amenity icon grid and photos — all working on the phone with no backend.

**Architecture:** A local `Api` (same interface as the live one) stores places and inquiries in `expo-sqlite/kv-store`, chosen by `DATA_MODE` in `dev/src/config.ts`. Pure helpers (time text, town/area lookup, street pick, amenity icons) are unit-tested; native pieces (MapLibre, pickers) are thin components mocked in Jest and checked on the emulator.

**Tech Stack:** Expo SDK 58, expo-router, `@maplibre/maplibre-react-native` ^11.5.1, `@react-native-community/datetimepicker` 9.2.1, `expo-image-picker` ~58.0.10, `expo-file-system` ~58.0.15, `expo-sqlite` ~58.0.18, `expo-asset`, `@expo/vector-icons` (MaterialCommunityIcons), Jest + RNTL 14, Vitest for `shared/`.

**Spec:** `mobile/docs/superpowers/specs/2026-12-12-dev-home-and-editor-design.md`

## Global Constraints

- No backend work, no Cloudflare changes, no network calls in local mode.
- `dev/` never imports `mobile/` at runtime; `mobile/` never imports `dev/`. Map files reach Dev by a copy script, not an import.
- Zero cost; no API keys; map, town and street lookup work offline.
- Place shape unchanged: hours `{label, time}` with time written `"8:00 AM – 5:00 PM"` (en dash, spaces); photos are strings in `images`.
- Colours from `useTheme()`; `type.*` presets; labels/buttons uppercase and tracked; friendly plain-English comments.
- RNTL 14: `render` and `fireEvent` are awaited; handlers use `onPress={() => void fn()}`.
- No commits (owner hasn't asked).

## Review Focus

1. Closing and reopening the app keeps every change (local store persists; first launch seeds once, never re-seeds over edits) — test in Task 2.
2. Deleting a place from the municipality list asks first and the list updates without a reload — test in Task 3.
3. A pin outside Matalom/Bato/Hilongos (or at sea) doesn't crash or pick a wrong area; it says the town isn't covered and keeps the area as chosen — test in Task 6.
4. An hours row whose closing time is before its opening time (overnight, e.g. 6:00 PM – 2:00 AM) is allowed and written correctly — test in Task 1.
5. Cancelling the photo picker or camera (or denying permission) changes nothing and shows no error — test in Task 5.

---

### Task 1: Shared amenities, icons and time text

**Files:**
- Modify: `shared/places.ts` (AMENITY_KEYS, AMENITY_LABELS; add AMENITY_ICONS)
- Create: `shared/time.ts`
- Test: `shared/__tests__/places.test.ts`, `shared/__tests__/time.test.ts`

**Interfaces:**
- Produces: `AMENITY_KEYS` (old 10 first, then: `restaurant, bar, kitchen, beach, wheelchair, firstaid, lifeguard, camping, hall, cards, generator, water, lockers, rooms`), `AMENITY_LABELS`, `AMENITY_ICONS: Record<AmenityKey, string>` (MaterialCommunityIcons names; the old 10 match `mobile/src/data/catalog.ts` exactly).
- Produces: `type Clock = { h: number; m: number }` (24h); `clockText(c: Clock): string` ("8:00 AM", "12:30 PM", "12:00 AM"); `hoursText(open: Clock, close: Clock): string` ("8:00 AM – 5:00 PM"); `parseHoursText(s: string): { open: Clock; close: Clock } | null`.

- [ ] **Step 1: Failing tests**
  - `AMENITY_KEYS` has 24 entries, starts with the old 10 in order, and every key has a non-empty label and icon.
  - `AMENITY_ICONS.wifi === "wifi"`, `.restrooms === "toilet"`, `.cottages === "tent"` (drift guard against Main's catalogue).
  - `clockText({h:0,m:0}) === "12:00 AM"`, `({h:12,m:30}) === "12:30 PM"`, `({h:17,m:5}) === "5:05 PM"`.
  - `hoursText({h:8,m:0},{h:17,m:0}) === "8:00 AM – 5:00 PM"`; overnight `hoursText({h:18,m:0},{h:2,m:0}) === "6:00 PM – 2:00 AM"`.
  - `parseHoursText("8:00 AM – 5:00 PM")` round-trips; `parseHoursText("6:00 PM - 2:00 AM")` (hyphen) also parses; `parseHoursText("Daytime")` is `null`.
- [ ] **Step 2:** `cd shared && npm test` → FAIL (missing exports).
- [ ] **Step 3:** Implement. Validator needs no change (it reads `AMENITY_KEYS`).
- [ ] **Step 4:** `npm test` and `npm run typecheck` → PASS. Also `cd ../mobile && npx tsc --noEmit` → clean (Main's catalogue is typed by its own key list; if it is typed by shared keys, add the 14 new entries there with the same icons — ruling).

### Task 2: Local data mode

**Files:**
- Create: `dev/src/localApi.ts`, `dev/src/seed/places.json`, `dev/src/seed/inquiries.ts`, `dev/scripts/make-seed.ts`
- Modify: `dev/src/config.ts` (`export const DATA_MODE: "local" | "live" = "local"`), `dev/src/api.ts` (add inquiry methods to the `Api` type), `dev/src/session.tsx` (local mode: `ready` true, token `"local"`, never redirects), `dev/jest.setup.js` (mock `expo-sqlite/kv-store` with an in-memory map), `dev/package.json` (`expo-sqlite`)
- Test: `dev/src/__tests__/localApi.test.ts`, `dev/src/__tests__/session.test.tsx`

**Interfaces:**
- Produces: `type Inquiry = { id: string; source: "main" | "overseer"; kind: "new_place" | "place_update" | "app_bug" | "establishment_update"; placeId?: string; name: string; message: string; sentAt: string; done: boolean }`.
- Produces: `Api` gains `listInquiries(): Promise<Inquiry[]>` (newest first) and `setInquiryDone(id: string, done: boolean): Promise<void>`; live `createApi` implements them by throwing `ApiError("server")` for now.
- Produces: `createLocalApi(store?: KV): Api` where `KV = { getItem(k): Promise<string|null>; setItem(k, v): Promise<void> }`; `listPlaces()` returns `{ version, places, changedAt: Record<string, number> }` (`changedAt` optional on the live type).
- Seed: `make-seed.ts` (run with `npx tsx`) writes the 24 sample places from `mobile/src/data/mock.ts` to `places.json` (build-time copy, like the backend seed); refuses to overwrite without `--force`.

- [ ] **Step 1: Failing tests** (`localApi.test.ts`, with an in-memory KV)
  - first `listPlaces()` returns 24 places, version 1.
  - `createPlace(input)` returns a place with id `bato-test-spot-xxxx` (area-slug-4 hex) and version 2; it appears in the next list; `changedAt[id]` is set.
  - `updatePlace(id, input)` without `images` keeps the stored images (same rule as the backend); unknown id → `ApiError("not_found")`.
  - `deletePlace(id)` removes it; unknown id → `not_found`.
  - invalid input → `ApiError("invalid", fieldErrors)` from `validatePlace`.
  - **persistence:** a second `createLocalApi(sameStore)` sees the edits and does not re-seed.
  - `listInquiries()` returns the sample inquiries newest first, with both sources present; `setInquiryDone(id, true)` persists.
  - session test: with `DATA_MODE = "local"` the session is ready with a token and never calls `signIn`.
- [ ] **Step 2:** `cd dev && npx jest src/__tests__/localApi.test.ts` → FAIL.
- [ ] **Step 3:** Implement; `session.tsx` uses `createLocalApi()` when `DATA_MODE === "local"`.
- [ ] **Step 4:** `npx jest` (whole suite) and `npx tsc --noEmit` → PASS.

### Task 3: Home, Municipalities and area lists

**Files:**
- Modify: `dev/app/index.tsx` (becomes Home)
- Create: `dev/app/areas/index.tsx`, `dev/app/areas/[areaId].tsx`, `dev/src/components/PlaceRow.tsx`, `dev/src/recent.ts`
- Test: `dev/src/__tests__/Home.test.tsx`, `dev/src/__tests__/Areas.test.tsx`, `dev/src/__tests__/recent.test.ts`

**Interfaces:**
- Consumes: `Api.listPlaces` (with `changedAt`), `Api.listInquiries`, `AREAS`.
- Produces: `recentlyChanged(places: Place[], changedAt: Record<string, number>, limit = 10): Place[]` — changed places newest first, then unchanged ones in list order, capped at `limit`.
- Home testIDs: `card-areas` (→ `/areas`), `card-add` (→ `/place/new`), `card-inquiries` (→ `/inquiries`, shows the count of not-done inquiries), list rows `place-row` (→ `/place/<id>`). Header label "E-LAAG: DEV", title "Home". Reloads on focus.
- Areas: rows `area-<id>` with "<n> places" → `/areas/<id>`. Area screen: its places (search not needed), each row has `delete-<placeId>` → Alert "Delete <name>?" → `deletePlace` → row disappears.

- [ ] **Step 1: Failing tests** — Home shows the three cards and the inquiry count "3" for 3 open sample inquiries; pressing each card pushes the right route; recent list puts a just-changed place first. Areas lists Matalom/Bato/Hilongos with correct counts; area screen lists only that area; delete asks, cancel keeps it, confirm removes it from the screen.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** `npx jest` + `npx tsc --noEmit` → PASS (update or remove the old `Places.test.tsx` cases the new Home replaces — ruling if dropped).

### Task 4: Inquiries screen

**Files:** Create `dev/app/inquiries.tsx`; Test `dev/src/__tests__/Inquiries.test.tsx`

**Interfaces:** Consumes `listInquiries`, `setInquiryDone`. Shows filter chips `filter-open` (default) / `filter-done` / `filter-all`; each card shows a source tag ("FROM E-LAAG" / "FROM OVERSEER"), the kind in words (New place, Place update, App bug, Establishment update), the place name when `placeId` matches a place (testID `inquiry-place-<id>` opens its editor), the message, the date, and a `done-<id>` button ("MARK DONE" / "REOPEN").

- [ ] **Step 1: Failing tests** — open filter shows only not-done; marking done moves it to Done and persists via `setInquiryDone`; place link pushes `/place/<placeId>`; empty state "Nothing here." when a filter has none.
- [ ] **Step 2–4:** FAIL → implement → `npx jest` + tsc PASS.

### Task 5: Editor — clock hours, amenity grid, photos

**Files:**
- Create: `dev/src/components/HoursEditor.tsx`, `dev/src/components/AmenityGrid.tsx`, `dev/src/components/PhotoPicker.tsx`, `dev/src/photos.ts`
- Modify: `dev/app/place/[id].tsx`, `dev/src/placeForm.ts` (form gains `images: string[]`; `fromForm` now includes `images`), `dev/jest.setup.js` (mock datetimepicker, expo-image-picker, expo-file-system), `dev/package.json`, `dev/app.json` (image-picker plugin with photo/camera permission text)
- Test: `dev/src/__tests__/HoursEditor.test.tsx`, `AmenityGrid.test.tsx`, `PhotoPicker.test.tsx`, `photos.test.ts`, `Editor.test.tsx`, `placeForm.test.ts`

**Interfaces:**
- `HoursEditor({ rows, onChange })` — rows are `{label, time}`; each row: label field `hours-<i>-label`, buttons `hours-<i>-open` / `hours-<i>-close` open the clock (`DateTimePicker mode="time"`); a row whose time doesn't parse shows its old text and "Tap the times to set them"; `hours-add`, `hours-remove-<i>`. New row default 8:00 AM – 5:00 PM.
- `AmenityGrid({ values, onChange })` — tiles `amenity-<key>`, `accessibilityState.selected`, icon + label, 4 columns.
- `PhotoPicker({ images, onChange })` — `photo-add-gallery`, `photo-add-camera`, thumbnails `photo-<i>`, `photo-remove-<i>`, `photo-cover-<i>` (moves it to index 0; index 0 shows a "COVER" tag).
- `photos.ts`: `keepPhoto(uri: string): Promise<string>` copies into `<documents>/photos/<random>.jpg` and returns the new `file://` URI.
- **Images rule change:** local mode now sends `images` (the editor owns them). The old "never send images" test becomes "sends the editor's images"; live mode is unchanged later work (ruling).

- [ ] **Step 1: Failing tests**
  - choosing 6:00 PM open and 2:00 AM close writes `"6:00 PM – 2:00 AM"` (Review Focus 4).
  - amenity tile toggles in and out; selected state set.
  - gallery pick adds a kept photo; cover moves it to first; remove drops it; **cancelled picker / denied permission adds nothing and shows no error** (Review Focus 5).
  - editor save sends `images` and the clock-made hours.
- [ ] **Step 2–4:** FAIL → implement → `npx jest` + tsc PASS.

### Task 6: Editor — map pin, town, street

**Files:**
- Create: `dev/scripts/copy-map.mjs` (copies `mobile/assets/map/region8.pmtiles`, `region8-towns.json`, `glyphs/NotoSansMedium-0-255.pbf`, `glyphs/OFL.txt` into `dev/assets/map/`; run from `postinstall`; `dev/.gitignore` adds `assets/map/`), `dev/src/map/tiles.ts`, `dev/src/map/glyphs.ts`, `dev/src/map/style.ts` (small: earth, water, roads with names, town labels), `dev/src/map/towns.ts`, `dev/src/map/street.ts`, `dev/src/components/LocationPicker.tsx`
- Modify: `dev/app/place/[id].tsx` (replace lat/lng fields), `dev/package.json` (maplibre, expo-asset), `dev/app.json` (maplibre plugin), `dev/metro.config.js` (`pmtiles`, `pbf` in `assetExts`, as Main does), `dev/jest.setup.js` (mock maplibre)
- Test: `dev/src/__tests__/towns.test.ts`, `street.test.ts`, `LocationPicker.test.tsx`, `Editor.test.tsx`

**Interfaces:**
- `townAt(lng: number, lat: number, towns?: Town[]): string | null` (point-in-polygon, same data format as Main's `whereAmI`).
- `areaForTown(town: string | null): AreaId | null` — matches `AREAS` names case-insensitively.
- `streetFrom(features: GeoJSON.Feature[]): string | null` — first feature with a non-empty `name` from the roads layers, preferring major roads.
- `addressFor(street: string | null, town: string | null): string` — `"Rizal Street, Bato"`, `"Bato"`, or `""`.
- `LocationPicker({ lat, lng, onPick })` where `onPick({ lat, lng, town, street })`; a tap moves the pin, queries rendered features in a 24 px box around the tap on layers `roads-major`/`roads-minor`, and calls `onPick`. Shows "Lat 10.3300 · Lng 124.7900" under the map.
- Editor on pick: sets lat/lng; sets area when `areaForTown` matches; else shows "<town> isn't one of E-Laag's towns yet." (or "This pin is outside the towns on the map." when town is null) and leaves the area; fills Address with `addressFor` only when Address is empty or still equals the last auto-filled value (never overwrites the owner's typing).

- [ ] **Step 1: Failing tests** — `townAt` finds Bato for a point inside its polygon and null at sea; `areaForTown("Bato") === "bato"`, `("Abuyog") === null` (Review Focus 3); `streetFrom` prefers a named major road and skips unnamed; editor: a pick in Bato sets area and address; a pick in Abuyog keeps the area and shows the note; typed address is not overwritten by a later pick.
- [ ] **Step 2–4:** FAIL → implement → `npx jest` + tsc PASS.

### Task 7: Native rebuild and emulator walkthrough

- [ ] **Step 1:** `cd dev && npx expo install` for the new packages (done inside Tasks 2/5/6), then `npx expo prebuild --platform android --clean` is NOT used (it would drop `local.properties`); instead `npx expo run:android --port 8082` rebuilds with the new native modules. Expected: BUILD SUCCESSFUL, app opens on Home.
- [ ] **Step 2:** On the emulator: Home cards → Municipalities → Bato → open a place → tap the map (address/area fill) → set hours by clock → toggle amenities → add a photo from the gallery → Save → appears first in "Recently changed". Inquiries → mark one done. Kill and reopen the app: changes are still there. Check the keyboard doesn't cover the bottom fields (earlier deferred check). Screenshots to the owner.
- [ ] **Step 3:** Final whole-plan review (fresh reviewer, most capable model), one fix pass, ledger.
