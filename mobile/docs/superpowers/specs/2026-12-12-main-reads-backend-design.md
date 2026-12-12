# E-Laag reads places from the backend (Step 2)

Owner approved on 2026-12-12: "option 1, go ahead". That choice means photos are kept as people
view them.

## Why

The owner deleted and edited places in E-laag: Dev, and nothing changed in E-Laag. E-Laag still reads
the sample list built into the app (`mobile/src/data/mock.ts`). Dev Mode only means something once
its changes reach every user, and E-Laag must keep working fully offline, as it always has.

## Goals

1. **E-Laag shows the backend's places.** That covers every screen that lists or shows places: Home
   (carousel, search, live list), area pages, place pages, the map and the Report form's place name.
2. **Offline first.**
   - The phone keeps the last downloaded places and works with them offline.
   - A fresh install with no signal shows the places built into the app (a recent snapshot of the
     backend).
3. **Cheap updates.** When E-Laag opens, and when it comes back to the front, it asks the backend
   for the data version. That is one tiny request. It downloads the full list only when the version
   has changed.
4. **Photos are kept as viewed** (the owner's choice).
   - A photo someone has seen stays on the phone and shows offline.
   - A photo never seen shows a plain placeholder while offline.
5. **All 24 amenities show** with the same icons and labels as Dev.

## Non-goals

- Town cover photos and the events card move to the backend. They stay built into E-Laag for now,
  and managing them from Dev is a later round.
- Live push updates while the app sits open. An update arrives at the next open or return to the
  front.
- Downloading every photo automatically. The owner picked "as viewed".

## Anti-goals

- **A broken or empty app** when the phone is offline, on a first launch, or when the backend is
  down.
- **Data costs for users.** There is no background downloading of photos they didn't ask for.
- **Disturbing Home's tuned animations.** New data must never make the carousel jump mid-drift.
- **Any cost.** Requests stay small and stay inside Cloudflare's free plan.

## Constraints

- Expo SDK 58. The libraries are already installed: `expo-sqlite` (its kv-store), `expo-image` (disk
  cache) and `expo-network`.
- `mobile/` never imports `dev/`. It may import `shared/`. That needs Metro's `watchFolders` pointed
  at `../shared`, as Dev's Metro config does.
- Backend routes are unchanged: `GET /v1/version` returns `{version}`, and `GET /v1/places` returns
  `{version, places}`. The place shape matches E-Laag's `Place` type.
- CLAUDE.md conventions apply: theme tokens, motion rules, the Home choreography, friendly comments,
  and no tests under `mobile/app/`.

## Approaches

- **(Chosen) One shared place source with a saved copy.** A `PlacesProvider` at the app root holds
  the current places.
  - It starts from the saved copy, or from the built-in snapshot if there is no copy.
  - It checks the version on open and on return to the front, and downloads, saves and swaps when
    the version changed.
  - Screens read places through `usePlaces()` instead of importing `mock.ts`.
- **Each screen fetches on its own.** Rejected: many requests, duplicated offline handling, and
  screens that disagree.
- **A full SQLite table per place, with sync.** Rejected for now. It is overkill for a few hundred
  places, and a single JSON copy in the kv-store is simpler and fast enough. It can be revisited
  if the list grows into the thousands.

## Design

### Data

- **Built-in snapshot.** `mobile/src/data/bundled-places.json` holds `{version, places}`.
  - A script, `npm run snapshot`, fetches it from the live backend, so release builds ship recent
    real data.
  - The first snapshot is taken now.
- **Saved copy.** The kv-store key `elaag-places` holds `{version, places}`. A corrupt or unreadable
  copy is ignored, and the app falls back to the snapshot.
- **`PlacesProvider` / `usePlaces()`** (in `mobile/src/data/places.tsx`). It returns
  `{ places, getPlace(id), version }`.
  - **On mount:** load the saved copy. If it is missing or older than the snapshot, use the
    snapshot. Then refresh.
  - **Refresh:**
    - `GET /v1/version` with a short timeout (about 10 s);
    - if it is newer than what we have, `GET /v1/places`, check the result is sane (an array of
      places with id and name), save it, then swap it in;
    - any failure is silent, and the app keeps what it has;
    - one refresh runs at a time;
    - on return to the front (`AppState` becoming `active`), refresh again if the last check was
      more than 5 minutes ago.
  - **Areas** stay as today: the three towns with their built-in cover photos.
- **The fetch helper** goes in `mobile/src/services/places.ts`, next to `reports.ts`, using the
  `API_URL` from `services/api.ts`.

### Screens

- **Reading places.** Every current importer of `places` or `getPlace` from `mock.ts` reads from
  `usePlaces()` instead: Home, the Carousel, SearchIndex, area page, place page, report form, map
  style and search. `mock.ts` keeps the area covers and events. The sample places move out to the
  snapshot.
- **A place deleted while open.** If someone is on a place page and an update removes that place,
  the page shows "This place is no longer on E-Laag." with a Back button. It never crashes or
  shows a blank page.
- **Home carousel.** It keeps the set of places it started with until Home is next entered, so an
  update arriving mid-drift never makes it jump. The live search list and area pages update right
  away.
- **Photos.**
  - `expo-image` with `cachePolicy="disk"` everywhere a place photo shows.
  - When a photo can't load (offline and never seen), a neutral tile in theme colours with the
    place's type icon shows instead.
- **Settings "DOWNLOAD FOR OFFLINE".** This button already exists but does nothing. It becomes the
  on-demand way to get everything:
  - it refreshes places now, then prefetches every place photo into the disk cache;
  - it shows progress, for example "Saving photos 12/40…", and then "Ready for offline";
  - this only ever happens when the user taps it, which fits the "as viewed" choice.

### Amenities

- E-Laag's `catalog.ts` switches to `shared/places.ts`'s `AMENITY_KEYS`, `AMENITY_LABELS` and
  `AMENITY_ICONS`, so all 24 show.
- An unknown key, which could only come from a future backend, is skipped instead of crashing.

## Claude's calls (owner may correct)

- **When updates are checked:** on open, and on return to the front after 5 or more minutes.
- **What's kept on the phone:** a single JSON copy in the kv-store.
- **The built-in snapshot** comes from the live backend through a script.
- **The carousel** holds its set until Home is re-entered.
- **A deleted place** shows "no longer on E-Laag" with a Back button.
- **Photos never seen offline** show a placeholder tile.
- **Settings' existing button** becomes the on-demand "save everything for offline".

## Left to the builder

- Exact component wiring, test layout, and how the provider is mocked in existing Jest suites.
- Whether the map's style code reads places through the hook or receives them as a prop.
