# E-laag: Dev — new home, municipalities, inquiries and a richer place editor

Date: 2026-12-12 · Status: owner asked to "do all of this without a backend for now"

## Why

The owner signed in to E-laag: Dev for the first time and wants it to feel like a real control
panel before any more Cloudflare work: a home with clear entry points, places grouped by
municipality, a place for inquiries, and an editor where you tap and pick instead of typing
coordinates, times and amenity names. Photos must be addable. Cloudflare comes after this.

## Goals

1. **Home** — three cards (Municipalities, Add Place, Inquiries) and a rolling list of places below.
2. **Municipalities** — shows the areas E-Laag covers, each with its place count. Tapping one lists
   its places; each can be opened to edit, or deleted (with a confirm).
3. **Add Place** — opens the editor with a blank form.
4. **Inquiries** — messages from the Main app (its Report screen: new place, place update, app bug)
   and from the Overseer app (establishment updates). Each shows where it came from, its type,
   the place it's about (if any), the message and when it was sent; it can be marked done.
5. **Editor**
   - **Location by pin:** a map of Region 8; tapping (or dragging the pin) sets the location.
     Latitude and longitude come from the pin (shown, not typed). The street under the pin and the
     town fill the Address field, which stays editable. The area is chosen from the pin's town when
     it's one E-Laag covers; otherwise a note says the town isn't covered yet.
   - **Hours by clock:** each hours row has a label (Daytime, Nighttime…) and an opening and
     closing time picked with the phone's clock picker. No typing times.
   - **Amenities as an icon grid:** a grid of icon tiles, tap to toggle. The list grows from 10 to
     a wider set (below).
   - **Photos:** pick from the gallery or take one with the camera, see them as thumbnails, remove
     one, and choose which is the cover (the first photo).

## Non-goals (this round)

- **No backend work and no Cloudflare changes.** Nothing new is deployed; Dev stops talking to the
  live Worker while in local mode (below).
- Main (E-Laag) does not read Dev's changes yet, and its Report screen still doesn't send.
- Adding or renaming municipalities (the list stays the three in `shared/places.ts`).
- Overseer app itself.

## Anti-goals

- Dev code or Dev data must never be compiled into E-Laag (unchanged rule; `noDevImports` guard).
- No paid service, no API key, nothing that only works online for the map: the pin, town and
  street lookup work offline from the bundled map.
- Changing the place data shape in a way the backend can't accept later. New fields stay inside
  the existing `Place` shape: hours stay `{label, time}` with `time` written as
  `"8:00 AM – 5:00 PM"`; photos stay strings in `images`.

## Decisions (Claude's calls, owner can overrule)

- **Local mode.** "Without a backend" is read as: Dev keeps its own copy of places and inquiries
  on the phone, behind the same `Api` interface the screens already use, so switching back to
  the live Worker later is one setting (`DATA_MODE` in `dev/src/config.ts`, `"local"` now). The
  copy starts from the same 24 sample places the backend was seeded with, stored with
  `expo-sqlite`'s key-value store. Sign-in is skipped in local mode (there's nothing to protect
  on the phone, and no server to check a password); the live-mode sign-in code stays.
- **Rolling list** on Home = "Recently changed": places newest-changed first (the local store
  stamps each change), so the owner sees what they just did. The owner didn't specify; easy to
  change.
- **Map** reuses Main's offline approach (MapLibre + a *copy* of `region8.pmtiles`, glyphs and
  `region8-towns.json` placed in `dev/assets/map/`; copying keeps Dev from importing Main). Town
  comes from the town borders (point-in-polygon, like Main's `whereAmI`); street comes from the
  road names in the map tiles near the pin (MapLibre's rendered-feature query). If no named road is
  near, only the town is filled in.
- **Clock picker:** `@react-native-community/datetimepicker` (free, Expo-supported).
- **Photos:** `expo-image-picker`; the chosen file is copied into Dev's own storage with
  `expo-file-system` so it survives the gallery changing, and its `file://` path goes in
  `images`. Uploading them to Cloudflare R2 is the backend round. Until then these paths only
  mean something on this phone.
- **Amenities:** icons and labels move to `shared/places.ts` (`AMENITY_ICONS`, using
  MaterialCommunityIcons names, the set Main already draws with) so Main and Dev can never
  disagree. New keys: restaurant, bar, kitchen, beach, wheelchair, first aid, lifeguard,
  camping, function hall, card/GCash payment, generator, drinking water, lockers, rooms. Main's own catalogue keeps working because its sample places only
  use the old keys; Main switches to the shared icons in Step 2.
- **Inquiries** in local mode are sample inquiries (a few from Main, a few from Overseer) so the
  screen can be built and tried. Real ones arrive with the backend round (an `/v1/inquiries`
  route that Main's Report screen and Overseer will post to).

## What's left to the builder

Layout details within the Cazmire style (colours from `useTheme()`, `type.*` presets, uppercase
tracked labels), file split, test approach (Jest, TDD; MapLibre and the pickers are mocked in
tests, and the map is checked by hand on the emulator).
