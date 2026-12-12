# E-Laag Dev, version 1: places — design

Date: 2026-12-11. Size: a project with three connected parts.

## Intent and the why

The owner wants to manage E-Laag's content without changing code. Today every place lives in
`mobile/src/data/mock.ts`, and any change means a new build.

**E-Laag Dev** is the owner's private admin app. Version 1 covers **places only**:

- add a place;
- edit any of its text details;
- delete it.

A saved change should **show up in E-Laag right away** for everyone who is online.

### Security

The owner's stated worry is reverse engineering. Dev must be a **separate app**, with its own
package and icon, and its code must never be compiled into E-Laag.

What actually protects the data:

- **There are no secrets in any app.**
- **The backend checks the owner's login on every change.**

So a copied Dev app, or an unpacked E-Laag, can't change anything.

## What the owner decided

- **A separate phone app.** Dev is its own Expo app (package e.g. `com.cazmire.elaag.dev`).
  - It's installed directly on the owner's phone, not through the Play Store.
  - It is not a mode inside E-Laag, and not a web page.
- **Changes go live straight away.**
  - There is no draft or publish step.
  - E-Laag users who are online see a change within about a minute.
- **Places first.** Areas and events stay bundled in E-Laag for now; Dev manages them in later
  versions.
- **No photos in v1.**
  - Photo upload comes straight after.
  - Existing sample places keep their current photo URLs.
  - A place added in Dev has no photos until then.
- **Repo layout: option 1.** New folders go beside `mobile/`, which does not move.

## Goals

1. A Cloudflare Worker with a D1 database. It serves the places publicly and accepts edits only
   from the signed-in owner.
2. E-Laag reads places from the backend:
   - it keeps a copy on the phone for offline use;
   - it picks up changes within about a minute while online.
3. The Dev app:
   - sign in;
   - a list of places grouped by area, with search;
   - add, edit and delete;
   - every place field except photos.
4. The 24 sample places are moved into the database as the starting data.

## Non-goals (v1)

- Photo upload, or editing the photo list.
- Editing areas or events, in Dev or the backend.
- The Overseer app.
- Sending reports for real (`src/services/reports.ts` still only logs).
- Push notifications, or live connections that update instantly.
- More than one Dev user, roles, or audit history.
- A web version of Dev.

## Anti-goals (a failure even if it works)

- **Any Dev code or Dev-only dependency in E-Laag's bundle.**
- **A password, key or token baked into either app's code or config.**
- **E-Laag that stops working offline,** or shows an empty app on first launch without internet.
- **Anything that costs money.**
  - Everything must fit the Cloudflare **free** plan.
  - No paid domain is needed in v1, because there are no photos yet.
- **Breaking the Android build of `mobile/`.** That means its path, the `local.properties` setup
  and the CMake fix (see README).
- **Changing Home's tuned motion,** or any existing E-Laag behaviour other than where the places
  come from.

## Constraints

- **Cloudflare free plan (checked 2026-12-11).**
  - Workers: 100,000 requests/day.
  - D1: 5M rows read/day, 100k rows written/day, 5 GB.
  - Since 2026-09-01, going over makes D1 queries **fail** until 00:00 UTC. Nothing is billed.
  - So the design keeps requests tiny and polling modest.
- **Expo SDK 58** for both apps. Read the versioned docs, including the monorepo guide, before
  writing Expo code (`mobile/AGENTS.md`).
- **Look and feel.** Dev uses the Cazmire look as E-Laag:
  - `useTheme()` tokens;
  - Plus Jakarta Sans with the `type.*` presets;
  - built-in `Animated` with the native driver.
- **Workflow.** Spec, then plan, then TDD, then review.
  - Tests never go under `app/` in either Expo app.
  - Commit only when the owner asks.

## Repo layout

```
e-laag/
  mobile/    E-Laag (unchanged location)
  dev/       E-Laag Dev, a separate Expo app
  shared/    code both apps (and the Worker where it fits) use: the Place type, the area list,
             the amenity catalog, place validation, the theme
  backend/   the Cloudflare Worker + D1 schema, migrations and seed
```

- **Keeping Dev out of E-Laag.** `mobile/` must never import from `dev/`.
  - A Jest test in `mobile/` scans `mobile/app` and `mobile/src` and fails on any import that
    resolves into `dev/`.
  - Metro only bundles what's imported, so this test is the guarantee.
- **The theme.** It moves to `shared/`. `mobile/src/theme/brand.ts` becomes a re-export, so
  E-Laag's own imports don't change.
- **How `shared/` is wired in** (npm workspaces vs a `file:` dependency plus Metro `watchFolders`)
  is left to the builder, with one hard rule: `mobile/`'s Android build and its existing
  `node_modules` must keep working. Verify with a real `npm run android` before moving on.
  - Prefer the option that changes `mobile/` least.

## Backend

- **Worker** in `backend/`, deployed to the free `*.workers.dev` address.
  - The address is public and not a secret, so it goes in each app's config.
- **D1 schema (v1):**
  - `places(id TEXT PRIMARY KEY, area_id TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`
    - `data` is the place as JSON, matching the shared `Place` type minus `id` and `areaId`.
  - `meta(key TEXT PRIMARY KEY, value TEXT)`, holding `version`: a number bumped by every write.
  - `login_attempts`, for rate-limiting sign-in. The builder decides its shape.
- **Endpoints:**
  - `GET /v1/version` → `{ version }`
    - Tiny; this is what E-Laag polls.
  - `GET /v1/places` → `{ version, places: Place[] }`
    - The whole list. It's small, tens of places of a few KB each.
  - `POST /v1/session` with `{ password }` → `{ token, expiresAt }`
    - Rate-limited: after 5 failures in 15 minutes, refuse for 15 minutes.
  - `POST /v1/places` → creates a place.
    - The Worker assigns the `id`: a slug from the area and name, plus a short random suffix.
  - `PUT /v1/places/:id` → replaces a place.
  - `DELETE /v1/places/:id` → deletes it.
  - Every write runs in one D1 batch: change the place, then bump `version`.
- **Auth:**
  - The owner's password is stored only as a Worker **secret** (a hash, via `wrangler secret`).
  - Sign-in returns a token signed with a second Worker secret (HMAC), valid for **30 days**.
  - Every write needs `Authorization: Bearer <token>`.
  - Reads are public.
- **Validation:** one shared validator in `shared/` checks a place before every write. It runs in
  both the Worker and Dev.
  - **Required (owner's decision):**
    - name;
    - type (from the `PlaceType` list);
    - `areaId` (from the area list);
    - a **map pin** (lat/lng within Region 8's bounds);
    - an **address**.
  - Everything else may be empty: landmark, hours, open days, availability note, amenities,
    facilities, fees, policies, phones, Facebook and verified date.
  - It rejects unknown amenity keys.
  - The Worker returns `400` with field messages, and Dev shows them next to the fields.
- **Seed:** a script turns today's 24 sample places, with their picsum photo URLs, into a D1 seed
  migration. Version starts at 1.
- **CORS** isn't needed (native apps only), but harmless.
- **Tests:** Vitest with Cloudflare's Workers pool (local D1), run with `npm test` in `backend/`.
- **Deploying** to the owner's Cloudflare account is an outward-facing step. The owner runs or
  approves `wrangler login` and the first deploy, and sets the secrets themselves. Claude never
  sees the password.

## E-Laag changes

- **A places store** replaces the static `places` import.
  - `app/index.tsx`, `app/area/[id].tsx`, `app/place/[id].tsx`, `app/report.tsx` and
    `SearchIndex.tsx` read places from it, through a React context or hook.
  - `getPlace` becomes a lookup on the store.
- **Data on the phone:**
  - **First launch** uses a **bundled snapshot**: today's sample data, generated from the same
    seed. So E-Laag works offline from the first second.
  - **After a successful download,** the latest `{ version, places }` is saved on the phone.
    - It goes in its own SQLite database name, not the one holding the theme setting, so
      clearing one can't wipe the other.
    - On web it uses `localStorage`, like the theme.
- **Checking for changes:**
  - **When:** on app start, when the app returns to the foreground, and every **60 s** while it's
    in the foreground.
  - **How:** each check calls `GET /v1/version`. Only if the number is higher does it fetch
    `/v1/places`, save it, and update the store.
  - **Failures:** a failed check is silent, and the app keeps what it has.
- **When new data shows:** screens re-render with new data as it arrives, with two exceptions.
  - **Home's carousel order** is still shuffled once per launch. New places join it on the next
    launch, so the tuned carousel never reshuffles mid-drift.
  - **A place that's deleted while its page is open** shows a calm "This place is no longer
    listed" state with a back button, not a crash.
- **Empty optional details (owner's decision: required = name, type, area, map pin, address).**
  - The shared `Place` type keeps `location.lat/lng` and `address` required. The other fields may
    be empty.
  - On E-Laag's place page, **a section with nothing in it is hidden**, not shown blank. That
    covers hours, open days, amenities, facilities, fees, policies, contact and verified.
  - Area cards and search must cope with an empty landmark or no hours.
  - The map and directions always work, because the pin is required.
- **Places without photos:** E-Laag must handle `images: []` everywhere.
  - The place page's cover slideshow currently does `% place.images.length`, which breaks at 0.
  - The Home grid and search `Card`.
  - The carousel already skips them.
  - The gallery.
  - With no photos, a place shows a plain `inkSurface` cover with its type icon (from `typeIcon`).

## Dev app

- **Project:** a separate Expo SDK 58 app in `dev/`.
  - Its own `app.json`: name "E-laag: Dev" (owner, 2026-12-12), package `com.cazmire.elaag.dev`, scheme `elaagdev`.
  - The same Windows path rules as `mobile/` (`C:\Android\Sdk`, CMake 3.31.6 in
    `local.properties`).
- **Build (Claude's call):** a **standalone release APK** that is sideloaded onto the owner's
  phone, so Dev works anywhere without a laptop running Metro.
  - The release signing keystore and its passwords live **outside the repo** (e.g. `C:\dev\keys\`),
    referenced from gitignored `gradle.properties`/env vars.
  - Updating Dev means rebuilding and reinstalling the APK.
  - A dev-client build is still used while developing it.
- **Screens (expo-router):**
  - **Sign in:** a password field and a sign-in button.
    - The token is saved with `expo-secure-store`.
    - When it expires, or the Worker returns `401`, you go back here.
  - **Places:** grouped by area, with a search field, a "+ New place" button, and tap a place to
    edit it.
  - **Place editor:** a form covering every `Place` field except `images`.
    - Name; type (picker); area (picker from the area list).
    - Address, landmark, lat/lng.
    - Hours: a list of label + time rows, add/remove.
    - Open days: 7 toggles.
    - Availability note.
    - Amenities: toggles from the shared catalog.
    - Facilities, policies and phones: editable lists.
    - Fees: label + amount rows.
    - Facebook link.
    - Verified date.
    - Save validates first (shared validator), then sends.
    - Errors show next to their field.
  - **Delete:** from the editor, with a confirm step that names the place.
- **Saving:**
  - Dev needs internet to save. Offline, saving shows "No connection, try again" and keeps the
    form as it is.
  - Last write wins, since there's one owner.
- **After a save,** Dev's list refreshes from `/v1/places`.

## Branch (owner's decision)

- Build on top of the **uncommitted** Events card work, on branch `feature/home-events-card`.
  - Nothing is committed until the owner asks.
  - The seed and the bundled snapshot read the current `mock.ts` with its events, so events'
    place links stay valid.
- **Risk the owner accepted:** the Events card and Dev v1 changes end up in one set of
  uncommitted changes.
  - Plans and ledgers note which files belong to which piece of work, so they can be committed
    separately later.

## Build order

Each step can be tested on its own before the next:

1. **Backend:** the Worker, the D1 schema and seed, the endpoints, auth and tests. Deploy it with
   the owner.
2. **Shared and E-Laag:**
   - the `shared/` package (with the theme re-export);
   - the import guard test;
   - the places store, the bundled snapshot, the phone cache and polling;
   - handling places without photos.
3. **Dev app:** the project setup and Android build, sign in, the list, the editor, delete.

**Owner's change (2026-12-12):** Step 3 is built **before** Step 2, so the owner sees the Dev
prototype sooner. Dev only needs the backend, which is already live. Until Step 2, Dev's edits
change the live data but don't show in E-Laag. The theme tokens and amenity labels are copied into
`shared/` during Step 3, and Step 2 points `mobile/` at them. Plan:
`plans/2026-12-12-dev-v1-step3-dev-app.md`.

## Calls made after the builder check (Claude's, the owner can change them)

- **Place ids stay stable.** The seed keeps today's ids (`matalom-1` …), so bundled events'
  `placeId` links keep working.
- **An event linked to a deleted place** opens its area page instead of a missing place.
  - Done by an E-Laag fallback in `eventHref` using the places store.
  - Dev doesn't know about bundled events in v1.
- **Verified date stays human text** (e.g. "December 11, 2026"). E-Laag shows it unchanged.
  - Dev's field has a "Today" button that fills in today's date in that format.

## Left to the builder

- How `shared/` is wired in (see Repo layout), within the hard rule.
- The `login_attempts` shape.
- The exact token format.
- The password-hash algorithm. It must be one the Workers runtime has (e.g. PBKDF2 via WebCrypto).
- Dev's exact layout and form components, within the Cazmire look.
- Request timeouts and retry backoff for E-Laag's checks.
