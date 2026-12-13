# Towns owned by Dev — design

Date: 2026-12-13. Status: draft for the owner's review.

## Why

E-Laag covers three towns: Matalom, Bato and Hilongos. That list is fixed in code
(`AREAS` in `shared/places.ts`). The cover photos on E-Laag's Show Areas cards are placeholder
pictures, also fixed in code (`areas` in `mobile/src/data/mock.ts`).

The owner wants to grow E-Laag town by town, without a code change or an app update:

- add a town from E-laag: Dev;
- give it a badge, a cover photo and places;
- turn it on when it's ready.

The owner also wants to change any town's cover photo, the existing three included.

This follows the project rule: don't hard-code content Dev Mode owns.

## What the owner decided

- **A town is both a badge and an area.** Adding one gives it a badge in Home's top row and a
  full area under Show Areas, with its own places and cover photo.
- **One list.** Each town has:
  - a logo;
  - a cover photo;
  - show/hide;
  - a position.

  Hiding a town hides its badge and its area together. The order is used for both the badge row
  and Show Areas. Dev's separate Badges screen goes away.
- **New towns start hidden,** so the owner can add places, a logo and a cover before anyone sees
  the town.
- **Every town's cover photo can be changed from Dev,** the existing three included.

## Goals

- Add, hide, show, reorder and (when empty) remove towns from Dev. The change reaches every
  E-Laag phone the way place changes do: with the version bump, through Downloads.
- Set and replace each town's logo and cover photo from Dev.
- Every part that uses the fixed list reads the stored town list instead:
  - Dev: the place and event editors' town choices, the Municipalities screen, the town page,
    and the partner picker;
  - the backend's "Unknown town" checks;
  - E-Laag: the badge row, Show Areas, the area screen, search, and town names on places and
    events.

## Non-goals

- Renaming towns. Names come from the bundled map, so they are always spelled like the map.
- Towns outside Leyte and Southern Leyte.
- A description, a map view or other new fields for a town. Only the cover and logo are new.
- Tapping a badge.

## Anti-goals (would count as failure even if it works)

- A town that shows as a badge but not as an area, or the other way round.
- E-Laag showing a town with no name, or a broken or blank cover, after a save or offline.
- A place or event left pointing at a town that no longer exists.
- Losing the logos, order or show/hide the owner already set in Badges.
- The first launch with no internet showing no towns.

## Constraints

- Zero cost. Use the existing Worker, D1 and R2. Covers and logos go to the existing photo
  storage.
- No secrets in the apps. Only the signed-in owner can change towns, as with places.
- `dev/` and `mobile/` never import each other. Shared rules live in `shared/`.
- Native-driver Animated only. Colours come from `useTheme()`, type from the `type.*` presets,
  and labels are uppercase and tracked.
- Home choreography stays exactly as tuned. Show Areas simply draws whatever towns are shown, in
  their order. It already handles any count by mapping over a list.
- Installed E-Laag APKs read everything from one call, `GET /v1/content`
  (`{version, places, events, badges}`). It must keep its `badges` field so they keep working
  until they're updated.

## Approaches considered

1. **A town list on the backend that replaces the badges list (chosen).** It is a new `towns`
   table:
   - `id`, `name`, `logo`, `cover`, `shown`, `sort`;
   - names are checked against the bundled map's town list.

   The existing badge rows move over. Everything switches from the fixed `AREAS` to this list.
   This is the only option that lets the owner add a town without a code change.
2. **Add a cover column to the existing badges table.** It means less moving of data. But adding a
   town would still need a code change, because the fixed `AREAS` list is what the place and event
   checks rely on. Rejected: it doesn't deliver "add a town".

## The design

### The town catalogue (which towns can be added)

- **A new shared module, `shared/towns.ts`,** holds the catalogue of towns that can be added:
  - every town in Leyte and Southern Leyte (43 + 19 = 62);
  - each entry has an `id` (a lowercase slug of the name, e.g. `macarthur`, `san-isidro`) and its
    `name` and province exactly as in the map's town data.
- **The catalogue is generated once from `mobile/assets/map/region8-towns.json`** by a small
  script and committed as data. That way the backend, which can't load the map file, knows it
  too.
- **The ids of the existing three stay `matalom`, `bato` and `hilongos`.** That way existing
  places and events keep their `areaId`.
- **No two towns in Leyte and Southern Leyte share a name** (checked against the map data), so the
  slug of the name is enough. If a wider province list ever brings a clash, that id gets a
  province suffix.
- **Widening to other provinces later** is a change to the generator's province filter.

### Data

- **A new D1 migration, `0006_towns.sql`:**
  - creates `towns (id TEXT PRIMARY KEY, name TEXT NOT NULL, logo TEXT, cover TEXT, shown INTEGER
    NOT NULL, sort INTEGER NOT NULL)`;
  - seeds the three existing towns, carrying over each one's logo, shown and sort from `badges`
    where a row exists;
  - leaves a town without a badges row shown, in today's order (Matalom, Bato, Hilongos);
  - gives them no cover yet. E-Laag shows its fallback, below, until the owner sets one;
  - leaves `badges` in place (not dropped) so an older Worker could still read it. Nothing writes
    to it any more.
- **Shared type and rules in `shared/towns.ts`:**
  - `Town = { id, name, shown, logo?, cover? }`. The list order is the position.
  - `validateTowns(list)`, used on save:
    - every id is in the catalogue, with the catalogue's name;
    - no duplicates;
    - `shown` is a boolean;
    - a logo or cover, if any, is an `https://` address (the same message style as badges:
      "A photo hasn't uploaded yet. Please try saving again.");
    - at least one town.
  - Removing a town is a list without it. The backend refuses with "Matalom still has places or
    events. Hide it instead, or move them first." if any place or event uses that town.
- **Types:** `AreaId` stops being a fixed union and becomes `string`. The fixed list survives as
  `ORIGINAL_TOWNS` (the three, in their order) only for fallbacks and the legacy `badges` field.
- **`isKnownTown(id, towns)`** replaces `AREAS.some(...)` in `validatePlace` and `validateEvent`.
  - The backend checks against the stored list, so a place can be put in a hidden town (that's how
    the owner fills it before showing it).
  - A place or event in an unknown town is refused with "Unknown town."

### Backend

- **`GET /v1/content` gains `towns`:** every town in order, hidden ones included, read in the same
  batch as places and events so the version always matches. E-Laag filters out the hidden ones.
  - It keeps `badges` for older E-Laag APKs, built from `towns` in the old shape
    `{ areaId, shown, logo? }`, for the three original ids only. Older apps skip ids they don't
    know anyway.
- **`GET /v1/towns`:** `{ version, towns }`, for Dev's Municipalities screen and editors. Anyone can
  read it, like places.
- **`PUT /v1/towns`** (owner only), the whole list at once, like badges today:
  - validates;
  - refuses removals that would orphan places or events;
  - replaces the rows and bumps the version in one batch;
  - deletes logos and covers that are no longer used, the same way photos removed from a place
    are deleted.
- **`GET` and `PUT /v1/badges` are removed.** Only Dev used them. An older Dev APK gets a clear
  error and must be updated; only the owner uses Dev.
- **Place and event saves check `areaId` against the stored towns.**
- **Photo uploads (covers)** use the existing upload route, unchanged.
  - Dev shrinks a cover on the phone before upload with the existing `shrinkPhoto`: 1600 px on the
    long side, JPEG.
  - Logos keep today's 512 px PNG.

### E-laag: Dev

- **The Municipalities screen becomes the one list.** It replaces both the current Municipalities
  list and the Badges screen; the Home card "Badges" is removed. Each row shows:
  - the logo circle (tap to choose or replace, as Badges does now);
  - a small cover thumbnail (tap to choose or replace; picked at a wide crop, about 16:9, to
    match the Show Areas card);
  - the town name and its place count;
  - SHOWN / HIDDEN;
  - up and down arrows.

  Tapping the name opens the town's places, as today.
- **ADD TOWN** at the end of the list opens a searchable picker of the catalogue towns not
  already in the list, grouped by province. Picking one adds it at the end, HIDDEN, with no logo
  or cover.
- **REMOVE** (in the row, for towns with no places or events) asks for confirmation, then takes
  the row out of the list.
- **Nothing reaches E-Laag until SAVE.** New logos and covers upload first. The flow is the same
  as Badges today:
  - unsaved changes guard on leaving;
  - retry keeps already uploaded photos;
  - the sign-in-expired path.
- **The place and event editors' town choice lists every town in the stored list, hidden ones
  included,** marked "(hidden)". Dev reads the list when the editor opens.
- **Dev's offline / local mode (`localApi.ts`)** gains the same towns store, seeded the same way,
  and keeps a copy saved before towns existed working.
- **Pin-to-town (`areaForTown`)** matches against the stored list, not `AREAS`. A pin in a town
  not yet added gives no town, as today for towns outside the list.

### E-Laag

- **Content gains `towns`.**
  - `Content = { version, places, events, towns }`. `towns` replaces `badges` in content and in
    the saved copy.
  - `applyUpdate` reads `towns` from `/v1/content`, with the rest.
- **A saved copy from before towns,** or a bundled snapshot without them, falls back to the three
  original towns, all shown, with logos taken from its `badges` if present.
- **`bundled-towns.json` replaces `bundled-badges.json`** in the snapshot script and the app.
- **One derived list, the shown towns in order,** feeds:
  - the badge row (`badgeAreas` is replaced);
  - Show Areas;
  - search's town matches;
  - the area screen;
  - town names on places, events and partners.
- **Place and event pages show a hidden town's name** if a place in it is somehow reached (say,
  through a link). Hidden towns are left out of lists only.
- **`mock.ts` areas are no longer used for towns.**
  - Its `Area` type keeps `id`, `name`, `image` (now the cover) and `logo`, filled from the town
    list.
  - The picsum covers go away.
- **Cover fallback when a town has no cover yet:** the town's first place's first photo, else the
  theme's placeholder surface with the town name. A shown town never looks broken.
- **Download for Offline and automatic downloads also save covers and logos** (`photoUrls`
  gains them).
- **Places in a hidden town:** they stay out of the carousel and search, and don't show anywhere
  until the town is shown. That way a half-filled town stays private.
  - *Builder's call* whether this lives in one shared "visible places" helper.
  - Events tied to a hidden town are hidden the same way.

### Errors and edge cases

- **Hiding a town now hides its places and events,** not just its logo. The migration carries
  `shown` over as is. On the live data today all three towns are shown, so nothing disappears.
- **Older E-Laag APKs don't know about hidden towns.** Until they're updated, they would show
  places in a hidden town in the carousel and search, with a blank town name for a new town.
  Accepted: the only installs are the owner's test APKs, which are rebuilt after the deploy.

- **Saving a removal while a place has just been added to that town on another phone:** the
  backend check refuses it with the message above.
- **Every town hidden:** E-Laag draws no badge row (as today) and Show Areas shows an empty-state
  line, "No towns yet." *Builder's call:* the copy.
- **A town in the stored list that isn't in the catalogue** (say, a future catalogue change):
  - it is still shown with its stored name;
  - the catalogue only limits what can be added.

## Testing

Test-first throughout, as usual:

- `shared/` rules:
  - catalogue membership, duplicates, photo addresses, at least one town;
  - place and event town checks against a given list.
- Backend:
  - migration seeding from badges;
  - GET and PUT towns;
  - removal refused when in use;
  - unused photos deleted;
  - `/v1/content` keeps the legacy `badges` shape and gains `towns`;
  - place and event saves against stored towns.
- Dev:
  - Municipalities list: add (hidden, at end), remove (only when empty), reorder, show/hide,
    logo and cover pick, save, unsaved guard;
  - editors list hidden towns;
  - localApi parity.
- E-Laag:
  - content parsing, including old copies;
  - bundled fallback;
  - hidden towns and their places and events stay out;
  - cover fallback;
  - offline photo URLs include covers and logos;
  - Home renders Show Areas from data;
  - choreography tests unchanged.

## Left to the builder

- Row layout details within the theme.
- The picker's search style.
- Exact error copy beyond the messages above.
- Whether the catalogue generator lives in `mobile/scripts/` or `shared/scripts/`.
- The cover thumbnail size.
- The cover's aspect ratio on the Show Areas card. Keep today's card; the cover just fills it.

## Rollout note

This changes the backend. The `0006` migration on the live database and the Worker deploy each
need the owner's go-ahead at the time, as usual.
- Order: migrate, then deploy. The old `badges` table stays, so an older Worker would still work
  if a rollback were needed.
- After the deploy, rebuild both APKs. Older E-Laag APKs keep showing the three original towns'
  badges until they're updated.
