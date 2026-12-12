# Dev photo gestures and better map: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Dev's photo grid uses double-tap for the cover and hold-to-select for removing.
- Dev's pin map gets:
  - a scroll fix;
  - NAV controls;
  - an always-dark detailed style with a Satellite mode;
  - a visual-only "me" dot;
  - full screen;
  - the town and street of the pin.

**Architecture:**
- **Photo grid.** `PhotoPicker` keeps its props and changes only its gestures.
- **Map split.** `LocationPicker` is split into:
  - `PinMap`, which draws the map, the controls and the dot, and is used inline and in a full-screen
    modal;
  - a thin wrapper that holds the mode, the last pick and the modal.
- **Pure helpers** live in `dev/src/map/` with unit tests: the style, the pan maths and the GPS
  colours. Location comes from `expo-location`, through a small hook used only by Dev.

**Tech stack:**
- Expo SDK 58;
- `@maplibre/maplibre-react-native` 11;
- `expo-location` (new in Dev);
- Jest with jest-expo and RNTL 14.

**Spec:** `mobile/docs/superpowers/specs/2026-12-13-dev-photos-and-map-design.md`

## Global constraints

- **Code boundaries.**
  - `dev/` never imports `mobile/`.
  - E-Laag's GPS helpers are copied into `dev/src/map/gps.ts`, not moved; the spec says no E-Laag
    changes.
- **Style.**
  - Colours come from theme tokens or `palette`. The map always uses `darkTheme`.
  - Labels are uppercase and tracked (`type.label` / `type.button`).
  - Motion uses `Animated` with `useNativeDriver: true`.
- **Satellite.**
  - Tiles: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}`.
  - `tileSize` 512, `maxzoom` 19.
  - Attribution: "Powered by Esri · Source: Esri, Maxar, Earthstar Geographics, and the GIS User
    Community".
- **Layer ids.** `roads-major` and `roads-minor` keep these ids.
- **Saved data.** A place saves only lat, lng, town and street. The position from the phone's location
  is never passed to `onPick`.
- **Tests and commits.**
  - Tests go in `dev/src/__tests__/`.
  - Run them with `cd dev && npx jest`, and typecheck with `npx tsc --noEmit`.
  - No commits until the owner asks.

## Review focus

1. **A fast tap in selection mode.** A double-tap while photos are selected must toggle twice (back to
   the same state), never set a cover. Test in Task 1.
2. **The photo list changing under a selection** (a photo added from the gallery). The selection
   clears, so REMOVE can't delete the wrong photo by index. Test in Task 1.
3. **The finger leaving the map with no `touchEnd`** (a cancel). The page must scroll again. Test in
   Task 3: `onTouchCancel` re-enables scrolling.
4. **Panning at the region edge.** The new centre stays inside `REGION_BOUNDS`. Test in Task 4.
5. **Location refused, or no fix yet.** There is no dot and no "go to me", and pin taps still work.
   Test in Task 5.

---

### Task 1: Photo grid gestures

**Files:**
- Modify: `dev/src/components/PhotoPicker.tsx`
- Test: `dev/src/__tests__/PhotoPicker.test.tsx`. Replace the test "a photo can be made the cover or
  removed", and change `photo-remove-0` in the last test to a hold-select plus remove.

**Interfaces:**
- **Props:** unchanged.
- **testIDs:**
  - `photo-<i>`: the Pressable around each image;
  - `photo-check-<i>`: shown when selected;
  - `photos-bar`;
  - `photos-count`, with the text "1 SELECTED" or "N SELECTED";
  - `photos-remove`;
  - `photos-cancel`;
  - `photos-hint`.

- [ ] **Step 1: Write the failing tests**

  The tests use `fireEvent.press` (twice in a row, which counts as a double-tap) and
  `fireEvent(el, "longPress")`.

  | Test | What it checks |
  |---|---|
  | "double-tap makes a photo the cover" | Start a, b, c, then press `photo-2` twice: the order becomes c, a, b. |
  | "one tap does nothing outside selection" | Press `photo-1` once: no change and no bar. |
  | "hold selects; the bar counts; tap toggles more" | Long-press `photo-1`: `photo-check-1` shows and `photos-count` is "1 SELECTED". Press `photo-2`: "2 SELECTED". Press `photo-1`: "1 SELECTED". |
  | "remove deletes the selected photos and clears the selection" | Select 0 and 2 of a, b, c, then press `photos-remove`: the list is `[b]` and there's no bar. |
  | "cancel clears the selection, nothing removed" | Self-explanatory. |
  | "a double-tap while selecting toggles, never sets a cover" | Select 1, then press `photo-2` twice: the order is unchanged and the count is 1. |
  | "the selection clears when photos change from outside" | Select 0, then add from the gallery (mocked pick): there's no bar. |
  | "hint text" | 2+ photos and none selected: "Double-tap for cover · hold to select". 1 photo: "Hold to select". While selecting: no hint. 0 photos: no hint. |
  | "accessibility actions" | `photo-1` has `accessibilityActions` with names `cover` and `select`. Firing `accessibilityAction` with `{nativeEvent:{actionName:"cover"}}` makes it the cover. |

- [ ] **Step 2: Run the tests**

  Run: `cd dev && npx jest PhotoPicker`

  Expected: the new tests FAIL (no `photo-check`, no bar), and the existing add and permission tests
  pass.

- [ ] **Step 3: Implement**

  - **Double-tap:** keep `lastTap = useRef<{ i: number; at: number } | null>`. A press on the same
    photo within `DOUBLE_TAP_MS = 300` is a double-tap.
  - **Selection:** keep `selected: Set<string>` keyed by `${uri}#${i}`. Clear it in a `useEffect` on
    `images.join("|")`.
  - **The cover photo:** a double-tap on index 0 does nothing.
  - **Remove the per-photo labels.** The checkmark is a Carmine circle with a `check` icon at the top
    right. Use the theme tokens `t.accent` and `t.onAccent`.

- [ ] **Step 4: Run the tests**

  Run: `cd dev && npx jest PhotoPicker EventEditor Editor`

  Expected: PASS.

### Task 2: Dark, detailed map style with satellite

**Files:**
- Modify: `dev/src/map/style.ts`
- Test: `dev/src/__tests__/pinMapStyle.test.ts` (new)

**Interfaces:**
- **Produces:**
  - `export type MapMode = "map" | "satellite"`;
  - `export const ESRI_TILE_URL`, `export const ESRI_ATTRIBUTION: string`;
  - `buildPinMapStyle(opts: { mode: MapMode; tilesUrl: string; glyphsUrl: string | null }): StyleSpecification`.
  - The theme and `isDark` parameters are removed. The style always uses `darkTheme`.

- [ ] **Step 1: Write the failing tests**

  - **"always dark"**: `background` paint `background-color` equals `darkTheme.background`.
  - **"map mode draws landuse and buildings, no imagery"**:
    - layer ids include `landuse`, `buildings`, `roads-minor`, `roads-major`;
    - there is no `satellite` layer;
    - there is no `esri` source.
  - **"satellite mode adds the imagery under the roads"**:
    - the `esri` source has `tiles` `[ESRI_TILE_URL]`, `tileSize` 512, `maxzoom` 19 and
      `attribution` `ESRI_ATTRIBUTION`;
    - the index of `satellite` is below the index of `roads-minor`;
    - there is no `buildings` layer.
  - **"labels: towns, villages, roads, water, points of interest"**:
    - with glyphs, the ids include `town-names`, `village-names`, `road-names`, `water-names`,
      `poi-dots`, `poi-names`;
    - `village-names` has minzoom 12, `road-names` minzoom 14, and `poi-names` and `poi-dots`
      minzoom 15;
    - with `glyphsUrl: null`, none of the `*-names` layers exist.
  - **"satellite labels are white with a dark halo"**: `town-names` `text-color` is `#FFFFFF`.

- [ ] **Step 2: Run them**

  Run: `npx jest pinMapStyle`

  Expected: FAIL (wrong signature and missing layers).

- [ ] **Step 3: Implement**

  - **Filters:**
    - `village-names`: `places` with kind `locality` and `kind_detail` not in
      `["city", "town"]`;
    - `town-names`: kind `locality` with `kind_detail` in `["city", "town"]`, or no `kind_detail`;
    - `poi-*`: `pois` with `["has", "name"]`;
    - `water-names`: `water` with `["has", "name"]`.
  - **Colours:**
    - water `#2A3036`;
    - park `#25302A`;
    - buildings `rgba(246,244,241,0.06)`;
    - POI dots `palette.carmineLight`.

- [ ] **Step 4: Run them**

  Run: `npx jest pinMapStyle LocationPicker`

  Expected: PASS. Update `LocationPicker`'s call to the new signature so typecheck passes.

### Task 3: Page doesn't scroll while the map is touched

**Files:**
- Modify: `dev/src/components/LocationPicker.tsx`
- Modify: `dev/app/place/[id].tsx` (the ScrollView gets `testID="editor-scroll"` and
  `scrollEnabled`)
- Test: `dev/src/__tests__/LocationPicker.test.tsx`, `dev/src/__tests__/Editor.test.tsx`

**Interfaces:**
- **Produces:** the `LocationPicker` prop `onTouchingChange?: (touching: boolean) => void`, fired from
  the map wrapper's `onTouchStart` (true), `onTouchEnd` (false) and `onTouchCancel` (false). The
  wrapper has testID `map-touch`.

**Ruling against the spec:** the spec said "a small context". A callback prop is simpler, because
there is one consumer.

- [ ] **Step 1: Write the failing tests**

  - **LocationPicker test:**
    - firing `touchStart` on `map-touch` calls `onTouchingChange(true)`;
    - `touchEnd` calls it with false;
    - `touchCancel` calls it with false.
  - **Editor test:** after `touchStart` on `map-touch`, `editor-scroll` has
    `props.scrollEnabled === false`. After `touchEnd`, it's true.

- [ ] **Step 2: Run them**

  Run: `npx jest LocationPicker Editor`

  Expected: FAIL.

- [ ] **Step 3: Implement.** In `place/[id].tsx`, add the state
  `const [mapTouched, setMapTouched] = useState(false)`.

- [ ] **Step 4: Run them**

  Run: `npx jest LocationPicker Editor`

  Expected: PASS.

### Task 4: NAV panel, zoom, pan and the Map/Satellite switch

**Files:**
- Create: `dev/src/map/nav.ts`, `dev/src/components/map/MapControls.tsx`,
  `dev/src/components/map/PinMap.tsx`
- Modify: `dev/src/components/LocationPicker.tsx` (it renders `PinMap`), `dev/jest.setup.js` (the map
  mock gains `Camera` ref methods, `getBounds` and `getCenter`, plus `GeoJSONSource` and `Layer`
  stand-ins)
- Test: `dev/src/__tests__/mapNav.test.ts` (new), `dev/src/__tests__/LocationPicker.test.tsx`

**Interfaces:**
- **Produces:**
  - `type Bounds = [west: number, south: number, east: number, north: number]`;
  - `panCenter(visible: Bounds, dir: "up" | "down" | "left" | "right"): [lng, lat]`. It moves the
    centre by a third of the visible width or height, clamped inside `REGION_BOUNDS`.
  - `ZOOM_MIN = 7`, `ZOOM_MAX = 19`;
  - `nextZoom(zoom: number, delta: 1 | -1): number`, clamped.
  - `PinMap` props:

    ```ts
    {
      pin: [number, number] | null;
      mode: MapMode;
      onMode: (m: MapMode) => void;
      onTap: (e: MapPressEvent) => void;
      height: number | "100%";
      onExpand?: () => void;
      onClose?: () => void;
      onTouchingChange?: (b: boolean) => void;
    }
    ```

  - **testIDs:** `map-nav`; `nav-zoom-in`, `nav-zoom-out`; `nav-up`, `nav-down`, `nav-left`,
    `nav-right`; `nav-pin`, `nav-me`; `map-mode-map`, `map-mode-satellite`; `map-expand`.
- **Camera moves:**
  - read the ref's `getBounds()`, `getCenter()` and `getZoom()`;
  - move with the camera ref's `easeTo({ center?, zoom?, duration: 300 })`;
  - check the exact `CameraRef` method names in `node_modules/@maplibre/maplibre-react-native` types
    first, and record the method used.

- [ ] **Step 1: Write the failing tests**

  - **mapNav:**
    - `panCenter([124.7, 10.3, 124.9, 10.5], "right")` gives `[124.8 + 0.0667, 10.4]`, checked with
      `toBeCloseTo` to 4 places;
    - `"up"` moves the latitude up by 0.0667;
    - panning past the region's east edge is clamped so the longitude is at most `REGION_BOUNDS[2]`;
    - `nextZoom(19, 1)` is 19, and `nextZoom(10, -1)` is 9.
  - **LocationPicker:**
    - the zoom and arrow controls are hidden until `map-nav` is pressed, then they are shown;
    - pressing `map-nav` again hides them;
    - `nav-zoom-in` calls the camera mock's `easeTo` with `zoom: 16` when the zoom is 15;
    - `nav-pin` shows only when there is a pin;
    - `map-mode-satellite` rebuilds the style: the `map` stand-in's `mapStyle.sources.esri` is
      defined.

- [ ] **Step 2: Run them**

  Run: `npx jest mapNav LocationPicker`

  Expected: FAIL.

- [ ] **Step 3: Implement**

  - The NAV panel opens with an `Animated` fade and slide (opacity and translateY, native driver,
    `motion.fast`).
  - **NAV button:** a 44 px Carbon round button with the label "NAV" in `type.label`. When open, it
    shows a `close` icon.
  - **Mode switch:** two small uppercase options at the top right. Map is the default.

- [ ] **Step 4: Run them**

  Run: `npx jest mapNav LocationPicker Editor`

  Expected: PASS.

### Task 5: "Me" dot (visual only)

**Files:**
- `npx expo install expo-location` in `dev/`.
- `dev/app.json` plugins gain
  `["expo-location", { "locationWhenInUsePermission": "E-laag: Dev shows where you are on the map. Your location is never saved." }]`.
- Create:
  - `dev/src/map/gps.ts`: a copy of E-Laag's `gpsQuality` and `gpsColor`, with `GPS_GREEN` and
    `GPS_YELLOW`;
  - `dev/src/map/useMyLocation.ts`;
  - `dev/src/components/map/MeLayers.tsx`.
- Modify: `PinMap.tsx` (draws `MeLayers` and enables `nav-me`), `dev/jest.setup.js` (an
  `expo-location` mock that is denied by default).
- Test: `dev/src/__tests__/gps.test.ts`, `dev/src/__tests__/useMyLocation.test.tsx`,
  `dev/src/__tests__/LocationPicker.test.tsx`

**Interfaces:**
- **Produces:**
  - `useMyLocation(active: boolean): { position: [number, number] | null; lastKnown: [number, number] | null; accuracyM: number | null; lastFixAt: number | null }`.
    It asks for foreground permission once when active, seeds `lastKnown` from
    `getLastKnownPositionAsync`, and watches with `Accuracy.High` and `timeInterval` 2000. It stops
    the watch on unmount or when inactive. If permission is refused or anything fails, every field
    is null.
  - `MeLayers({ position, lastKnown, accuracyM, quality })` draws, with E-Laag's paints:
    - `me-last-known`: radius 7, Parchment at opacity 0.35, Carbon stroke 2 at 0.6;
    - `me-accuracy`;
    - `me-glow`: radius 16, blur 0.8, glow colour at opacity 0.55;
    - `me-dot`: radius 7, Parchment `palette.parchment` with a Carbon `palette.carbon` stroke 3.
  - The glow is `gpsColor(quality, true)`.

- [ ] **Step 1: Write the failing tests**

  - **gps:** the same cases as E-Laag's gps tests for quality and colour (good < 20 m and fresh,
    unstable, low, none).
  - **useMyLocation:**
    - granted, then a fix → `position` is set;
    - denied → all null and `watchPositionAsync` not called;
    - unmount → the subscription's `remove` is called.
  - **LocationPicker:**
    - with the location mocked as granted plus a fix, the layers `me-dot` and `me-glow` render and
      `nav-me` shows;
    - when denied, there is no `me-dot` and no `nav-me`, and a map tap still calls `onPick` with the
      tapped point, not the phone's position.

- [ ] **Step 2: Run them**

  Run: `npx jest gps useMyLocation LocationPicker`

  Expected: FAIL.

- [ ] **Step 3: Implement.** Recompute `quality` every 1 s with a `setInterval` while there is a fix,
  so the glow ages the way it does in E-Laag.

- [ ] **Step 4: Run them**

  Run: `npx jest gps useMyLocation LocationPicker`

  Expected: PASS.

### Task 6: Full screen and pin details

**Files:**
- Modify: `dev/src/components/LocationPicker.tsx`
- Test: `dev/src/__tests__/LocationPicker.test.tsx`

**Interfaces:**
- **testIDs:** `map-expand` opens a `Modal` (testID `map-fullscreen`) holding a second `PinMap` with
  `height="100%"` and `onClose` (testID `map-close`). The details line has testID `pin-details`.

- [ ] **Step 1: Write the failing tests**

  - Pressing `map-expand` shows `map-fullscreen`. A tap on the full-screen map (the second `map`
    stand-in) calls `onPick`. `map-close` hides the modal.
  - After a tap that gives town Bato and street "Rizal Street", `pin-details` reads
    "Bato · Rizal Street · Lat 10.3291 · Lng 124.7882".
  - With `lat` and `lng` props for a spot in Bato and no tap this session, it reads
    "Bato · Lat … · Lng …" (the town comes from `townAt`).
  - With no town (a point at sea), the town is left out: "Lat … · Lng …".
  - The existing text "Tap the map to drop the pin." is unchanged.

- [ ] **Step 2: Run them**

  Run: `npx jest LocationPicker`

  Expected: FAIL.

- [ ] **Step 3: Implement.** The mode is shared between the small map and the full-screen map.
  `lastPick` is kept in state and cleared when the `lat`/`lng` props change to a point that no
  longer matches it.

- [ ] **Step 4: Run the full suite and typecheck**

  Run: `cd dev && npx jest && npx tsc --noEmit`

  Expected: all pass, and tsc is clean.

### Task 7: Rebuild Dev and walk through it on the emulator

- [ ] **Step 1: Rebuild Dev**

  Stop the Dev Metro, then run `cd dev && npx expo run:android --port 8082` (a native rebuild for
  `expo-location`).

  Expected: the build succeeds and Dev opens.

- [ ] **Step 2: Walk through the photos**

  Open a place with 3 or more photos:
  - double-tap → the cover moves;
  - hold → a checkmark and the bar appear;
  - REMOVE → the photo goes;
  - leave without saving (so the owner's data isn't changed), choosing Discard.

- [ ] **Step 3: Walk through the map**

  - drag on the map: the page doesn't scroll;
  - NAV → zoom and arrows work;
  - Satellite shows the imagery with roads;
  - labels show (villages, POIs);
  - set an emulator location in Bato with
    `adb emu geo fix 124.7882 10.3291` → the dot shows, and "go to me" works;
  - the expand button opens full screen;
  - the pin details show the town and street.

- [ ] **Step 4: Check the pin isn't saved**

  Discard the changes; don't save the owner's place.
