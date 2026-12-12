# E-Laag — handover from a Claude Code session (2026-12-01)

This summarises a long working session in Claude Code on the owner's second Windows laptop. Use it as
background for this Project. You can't see the code from here unless the owner pastes files or links
the repo, so ask for specific files when you need exact details. Everything below is on GitHub.

## 1. The project in one paragraph

**E-Laag** ("laag" is Cebuano/Bisaya for going out or a trip) is a **free, non-commercial,
offline-first tour guide app for Leyte** (Matalom, Bato, Hilongos), branded **Cazmire Creates**.

- **Stack:** Expo SDK 58, React Native 0.88.1, React 19.3, expo-router, strict TypeScript, Jest with
  @testing-library/react-native 14 (`render` is async there).
- **Repo:** `github.com/Adizyzy110522/e-laag`. The app lives in `mobile/`. There is one branch,
  **`master`**, whose latest commit is **`6be4e8d`**.
- **Docs in the repo:**
  - `README.md`: setup for a new Windows laptop.
  - `CLAUDE.md`: project rules and context.
  - `mobile/docs/superpowers/`: a design spec and an implementation plan for each feature.

## 2. What the app does today

- **Home:**
  - a rotating greeting ("Arat na!", "Asa ta ron?", …) and a search bar;
  - an endless, draggable carousel of place photos;
  - a swipe-up "Show areas" panel;
  - live search results.
  - The motion sequence on this screen was tuned with the owner and must be kept.
- **Area:** the places in one area.
- **Place:**
  - The cover photo, name and **IMAGES / DETAILS** tabs are a **fixed header**; only the tab content
    scrolls, and each tab opens at the top.
  - **Swipe sideways** to switch tabs.
  - **Images** is a bento grid. Tapping a photo opens a **full-screen gallery** with swipe, a
    thumbnail strip, a "3 / 7" counter and a back button.
  - **Details** has type, location (opens an **offline MapLibre map** of Region 8 with routing and
    GPS), hours, days open, amenities (18 px icons), facilities, fees, policies, contact and last
    verified date.
  - A **flag button** (top right) opens Report pre-set to "Place update" for that place.
- **Report to Dev:** a form with three types (New place / Place update / App bug). Opened from a
  place, it shows "About: <place>", the hint asks "What changed?", and the report includes the
  place id. **Sending is still simulated:** `src/services/reports.ts` only logs.
- **Settings:**
  - a "← Settings" header with a back button;
  - **Appearance: System / Light / Dark**, remembered on the device;
  - a "Download for offline" button that is still a stub.

**Data is still mock** (`mobile/src/data/mock.ts`, sample places with picsum.photos images). No
backend exists yet.

## 3. Rules the owner set (from CLAUDE.md)

- **Zero cost is a hard requirement:** free and open services only.
- **Offline first.** The Region 8 map, roads and towns are bundled in `mobile/assets/map/`.
- **Data-driven.** Never hard-code content that the planned admin app will own (images, area lists,
  greeting phrases).
- **Look and feel:**
  - Colours always come from `useTheme()`. Palette: Carbon #171717, Parchment #F6F4F1, Carmine
    #B72133.
  - Text uses the `type.*` and `fonts.*` presets (Plus Jakarta Sans). Labels and buttons are
    uppercase and tracked.
- **Motion:** built-in `Animated` with `useNativeDriver: true` (no Reanimated); `motion.ease` is
  `bezier(0.22,1,0.36,1)`; screens play an exit animation before they navigate.
- **Code comments:** plain, friendly English that explains the intent.
- **Workflow:** spec → plan → TDD → review, with the documents in `mobile/docs/superpowers/`.
  - Tests live in `mobile/src/`, **never** `mobile/app/` (expo-router would bundle them as screens).
  - Commands: `npx jest` and `npx tsc --noEmit`, run from `mobile/`.
- **Git:** commit or push only when the owner asks. Work on a branch, then merge into `master`.

## 4. What happened in this session, in order

1. **Repo was split across two branches.** All the recent work (map, carousel, tests) was on
   `feature/place-map-modal`, 61 commits ahead of `master`.
   - It was fast-forwarded into `master` and the branch was deleted.
   - The README line telling you to check out that branch was removed.
   - The git remote now pushes as the `Adizyzy110522` GitHub account; another account was signed in
     on this laptop.
2. **New-laptop Android setup.** Two non-obvious traps, now documented in the README and CLAUDE.md:
   - **The Android SDK must sit at a path without spaces (`C:\Android\Sdk`).**
     - Why: the Windows username has a space. CMake then calls the compiler by its short DOS name
       (`CLANG_~1.EXE`), and with `-no-canonical-prefixes` clang runs as C instead of C++. libc++
       is never linked, which gives hundreds of `undefined symbol: std::__ndk1::…` errors.
     - The SDK was moved there; `ANDROID_HOME`, `PATH` and the emulator config were updated.
   - **CMake 3.31.6 is required.** CMake 3.22.1's ninja fails with "Filename longer than 260
     characters".
   - Both are set in `mobile/android/local.properties` (`sdk.dir`, `cmake.dir`). `android/` is
     generated, so recreate that file if `android/` is deleted.
   - After changing the SDK path or CMake version, delete the `.cxx` folders.
   - Run only one build at a time; two at once caused a one-off `CMAKE_RC_COMPILER` error.
3. **Theme switch** (Settings → Appearance).
   - Saved with `expo-sqlite/kv-store`, key `theme-mode`.
   - Web uses `localStorage` instead (`themeStorage.web.ts`), because the SQLite web build can't be
     bundled.
4. **Place photo gallery** (`src/components/ImageViewer.tsx`).
5. **Carousel intro blink fixed.**
   - Cause: cards waiting off-screen had their reveal scheduled at the *start* of the entry slide,
     as if the strip were already in place, so one could pop in at the right edge mid-slide.
   - Fix: reveals are now scheduled only once the slide has landed.
6. **Settings back button.**
7. **Place page changes:** smaller amenity icons, fixed cover and tabs, swipe between tabs, report
   flag with the pre-set Report screen.
8. **Review follow-ups:**
   - A swipe that reverses before release no longer switches tabs.
   - "About" and the place id apply only to Place update reports.
   - "Air-conditioned" wraps after the hyphen instead of mid-word.
   - The whole area under the tabs takes swipes.
   - Clearer report hint, and a screen-reader label on the back button.

Every feature was built test-first and reviewed, then checked on an Android emulator. Latest state:
**41 test suites, 364 tests passing**, type check clean, web export builds.

## 5. Running it (Windows laptop)

- First native build: `cd mobile && npm ci && npm run android`. The first one takes about
  30 minutes.
- Day to day: `npx expo start --dev-client`, then open E-Laag on the emulator or phone.
- Rebuild with `npm run android` only when native packages change.
- For a phone on USB, also run `adb reverse tcp:8081 tcp:8081`.

## 6. Known loose ends (small, not urgent)

- **Gallery:**
  - For one frame on reopen it can show the previous counter and fade state.
  - On web, swiping doesn't update the counter or outline.
  - It doesn't re-align if the screen width changes (the app is portrait-locked).
  - Photos have no screen-reader labels.
  - Places with many photos could load them more lazily.
- **Code:**
  - The old `PageHeader` component is no longer used.
  - The theme `setMode` isn't memoised (harmless).
- **Placeholders:**
  - `src/config/contact.ts` still has placeholder links.
  - The Home background image is unset.
  - The greeting phrases are hard-coded; they should come from data later.
- **For later:** the planned offline cache should use its own SQLite database name, so clearing it
  can't erase the theme setting.

## 7. The owner's bigger plan: three apps (not built yet)

**E-Laag Overseer → E-Laag Dev → E-Laag Main → consumers**

- **E-Laag Main:** today's consumer app.
- **E-Laag Dev:** the owner's private admin app, so place updates no longer need code changes. It
  can:
  - add, edit, delete and replace places and areas;
  - upload photos and pick amenities;
  - control everything Main shows.
- **E-Laag Overseer** (working name; "E-Laag Partner" or "E-Laag for Business" were suggested):
  establishment owners send updates (events, sales, renovations, changed info) to the Dev app. The
  owner reviews them and applies them to Main.

**Recommended architecture** (the owner hasn't decided yet):

- **One shared backend** that all three apps talk to; they never talk to each other directly. A
  Cloudflare Worker (API) + D1 (database) + R2 (photos), all free tier.
  - Main downloads and caches data for offline use (expo-sqlite plus image files) and sends reports.
  - Dev does the editing, uploads and publishing, and has an **inbox** for Overseer submissions and
    Main's reports.
  - Overseer submits updates and sees each one's status (new → in review → applied / declined).
- **Draft, then publish:** Dev edits are drafts until published. Publishing bumps a version number,
  and Main syncs "everything changed since version N", so users never see half-edited places.
- **Place announcements with start and end dates** (event, sale, closed for renovation), so most
  owner updates appear and expire by themselves.
- **Overseer sign-in by invite code:** Dev generates a code tied to a place. No email service is
  needed, and owners can only submit for their own place. Dev access could use Cloudflare Access,
  which is free for small teams.
- **Monorepo layout:** `apps/main` (today's `mobile/`), `apps/dev`, `apps/overseer`,
  `packages/shared` (types, amenity catalog, theme, components, API client), `backend/`.
- **Dev and Overseer may not need the Play Store:** Dev can be a direct install or run in a browser;
  Overseer could start as a web link.
- **To check before committing:** R2's free `r2.dev` address is rate-limited and not meant for
  production. A custom domain costs about $10 a year, which may bend the zero-cost rule. Verify the
  current free-tier limits.

**Suggested build order (each step useful alone):**

1. Backend, with Main reading from it: move the mock data into D1 and the photos into R2; Main
   caches them; reports go through for real.
2. Dev app.
3. Overseer app.

**Next agreed step:** design step 1, the backend and its data model.
