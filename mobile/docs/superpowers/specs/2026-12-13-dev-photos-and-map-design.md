# Dev: photo gestures and a better map — design

Date: 2026-12-13. Approved by the owner in conversation ("keep all suggestions, go ahead").

## Why

- **Photos.** Every photo in Edit Place's grid has its own Cover and Remove labels. The owner finds
  them irritating.
- **Map, moving around.** Dev's map is hard to move around in the emulator, where there is no pinch.
  Worse, dragging the map scrolls the page instead. That happens on a real phone too.
- **Map, what it shows.** The map is light and bare (roads and town names only). The bundled map file
  holds much more than is drawn.
- **Online.** Dev works online, so satellite imagery is fine there.
- **Location.** Seeing "where I am" helps when pinning a place you are standing at. Only the pin is
  saved.

## Goals

### 1. Photo grid (PhotoPicker; used by Edit Place and Edit Event)

- The grid stays. The per-photo Cover and Remove labels go.
- **Double-tap** a photo to make it the cover: it moves to first place and the red COVER tag follows
  it.
  - Double-tapping the cover itself does nothing.
- **Hold** a photo to select it. A red checkmark appears on the photo.
  - While one or more photos are selected, a **single tap** selects or unselects a photo.
  - Double-tap does not set a cover while photos are selected.
- **Selection bar.** While anything is selected, a bar appears above the grid with:
  - "N SELECTED";
  - **REMOVE**, which removes the selected photos and clears the selection;
  - **CANCEL**, which clears the selection.
- **No "are you sure?"** Nothing is saved until Save, and leaving with unsaved changes already asks.
- **Hint.** While there are 2 or more photos and none are selected, a hint shows under the grid:
  "Double-tap for cover · hold to select". It is hidden while selecting, because the bar says
  enough then.
  - *Builder's call:* with only one photo there is no cover to choose, so the hint reads
    "Hold to select".
- The selection is cleared whenever the photo list changes from outside (photos added, form reset).
- **Accessibility.** Each photo keeps an accessible label and offers accessibility actions: "Make
  cover" and "Select" or "Unselect", so screen readers can still do both.
- Edit Event uses the same component and gets the same behaviour.

### 2. Map (LocationPicker, Edit Place)

**Scroll fix**
- While a finger is down on the map, the page does not scroll.
- When the finger lifts, the page scrolls again.
- So swipe and pinch move the map on phones and in the emulator.

**NAV**
- A round **NAV** button sits in the lower-right corner of the map. Tapping it opens a small panel:
  - **+ / −** zoom one level, animated;
  - **↑ ↓ ← →** move the map a third of its width or height, animated, staying inside the region
    bounds;
  - **go to pin** (only when a pin exists) and **go to me** (only when there is a location fix).
- Tapping NAV again closes the panel. NAV changes to a close (×) icon while the panel is open.

**Map / Satellite**
- A two-option switch sits at the top right of the map, defaulting to Map.
- Satellite uses Esri World Imagery, the same tiles and attribution as E-Laag.
- In Satellite, the roads and labels are drawn over the imagery. The street lookup on tap keeps
  working, because it reads the road layers.
- If the imagery doesn't load, the offline map underneath still shows, as in E-Laag.

**Always dark**
- The map uses the dark palette whatever the phone's theme. The rest of Dev keeps following the
  phone.

**More detail, all from the bundled `region8.pmtiles`**
- **Layers already in the file:** `landuse`, `landcover`, `buildings`, `pois`, `places`, `water`
  and `roads`.
- **Fills:**
  - landuse: parks, forest, farmland, grass;
  - buildings, from zoom 14.
- **Labels** (need the bundled glyphs; without them, no labels, as now):
  - town names;
  - village and barangay names (`places`, other localities), from zoom 12;
  - road names, from zoom 14;
  - water names, such as rivers and the sea;
  - point-of-interest names (`pois` with a name), shown as a small dot plus name from zoom 15.
- **Unchanged:** the layer ids `roads-major` and `roads-minor` stay as they are, because the street
  lookup reads them.

**Me (visual only)**
- Dev shows the phone's position, drawn the way E-Laag draws it:
  - a Parchment dot with a Carbon ring;
  - a soft glow coloured by GPS quality: green good, yellow unstable, Carmine low;
  - a faint accuracy circle;
  - before the first fix, the last known position as a dimmed dot.
- The position is never saved, sent or used for the pin.
- Location permission is asked when the map first appears.
  - If it is refused, there is no dot and no "go to me", and nothing else changes.
- **Not included:** E-Laag's heading chevron. It needs the motion sensors and two more native
  modules, which is out of scope for a visual-only dot. *(Builder's call.)*

**Expand**
- An expand button sits at the top left of the map and opens the same map full screen, in a modal.
  It has:
  - the same NAV, the Map/Satellite switch and the dot;
  - a close button.
- Tapping the full-screen map drops the pin exactly as the small map does. Closing it returns to the
  form with the pin kept.

**Pin details**
- Under the map, after a pin is dropped, show the town and the street, for example
  "Hilongos · Rizal St". After it comes "Lat … · Lng …".
- If the town or street is unknown, it is left out.

## Non-goals

- No change to what is saved for a place: lat, lng, town and street, as today.
- No offline satellite.
- No rotation or tilt.
- No changes to E-Laag.

## Constraints

- **Zero cost.** Esri imagery is fine while the app is free. If monetization ever comes up, revisit
  it (see CLAUDE.md).
- **Code boundaries.** `dev/` and `mobile/` don't import each other. What both need moves to
  `shared/`, or is copied when it's tiny.
- **Location module.** Adding `expo-location` to Dev needs one native rebuild of the Dev client
  (`npx expo run:android` in `dev/`), with a location permission string in `app.json`.
- **House style:**
  - colours from theme tokens;
  - `type.*` presets;
  - uppercase, tracked labels;
  - built-in `Animated` with the native driver.
- **Tests.** They live in `dev/src/__tests__/`, never under `dev/app/`.

## Approaches considered

- **Double-tap.**
  - *Chosen:* our own timing on `Pressable` (two taps within 300 ms).
  - *Rejected:* a gesture library. It would add a dependency, and the double-tap would fight the
    long-press.
- **Scroll fix.**
  - *Chosen:* lock the parent ScrollView while the map is touched, through a small context the
    editor provides.
  - *Rejected:* `nestedScrollEnabled` alone, which doesn't stop the page from taking map drags on
    Android.
- **Location.**
  - *Chosen:* `expo-location` plus our own GeoJSON layers styled like E-Laag's.
  - *Rejected:* MapLibre's built-in user-location view, because its look can't match E-Laag's.

## Left to the builder

- Exact sizes and placement of the buttons and the panel, within the house style.
- The pan step's animation length.
- How the full-screen modal reuses the small map's code.
