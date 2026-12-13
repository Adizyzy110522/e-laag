# E-Laag — project context for Claude Code

E-Laag ("laag" = Cebuano/Bisaya for going out or a trip) is a **free, non-commercial**, offline-first
tour guide app for Leyte, branded "Cazmire Creates". Setup steps are in `README.md`.

- `mobile/`: E-Laag, the consumer app (`com.cazmire.elaag`, Metro on port 8081).
- `dev/`: E-laag: Dev, the owner's admin app (`com.cazmire.elaag.dev`, Metro on port 8082).
- `backend/`: the Cloudflare Worker API (D1 database `e-laag`, R2 bucket `e-laag-photos`).
- `shared/`: code both apps and the backend use (places, events, towns, validation, theme, release
  signing). `dev/` and `mobile/` never import each other.

Before writing Expo code, read the versioned docs at https://docs.expo.dev/versions/v58.0.0/
(`mobile/AGENTS.md`).

## Decisions that shape the code

- **Zero cost is a hard requirement.** Use free and open services only.
  - The satellite layer uses Esri World Imagery, which is fine while the app is free.
  - If monetization ever comes up, flag that it must be revisited (fallback: Sentinel-2 Cloudless 2016,
    CC BY 4.0).
- **Offline first.** The Region 8 map, roads and towns are bundled in `mobile/assets/map/`.
- **Dev owns the content.** The owner adds, edits and deletes towns, places and events and sets
  their photos in E-laag: Dev; changes reach every E-Laag user through the backend.
  - So build consumer features data-driven, from the towns, places and events the backend serves.
    Never hard-code content Dev owns (images, town lists, greeting phrases).
  - Three sample places with picsum photos are still live, on purpose, until real ones replace
    them. The owner's Wi-Fi can't reach picsum's image server over IPv6, so those photos load slowly
    on the phone; that's the network, not the app.
- **Backend:** the Worker is live at `https://e-laag-api.zyrell-baculi3.workers.dev`. E-Laag caches
  content offline (expo-sqlite, expo-image's disk cache), and each APK carries a snapshot of it
  (`mobile/scripts/snapshot-places.mjs`). Remote migrations and deploys need the owner's OK each time.
- **Release signing:** both apps are signed with the owner's private release key, which lives
  outside the repo (README.md, "The release key"). Never commit a key or its password.
- **Windows:** keep the repo at a short path (`C:\dev\...`). Deep paths break the Android C++ build.
  - The Android SDK must be at a path without spaces (`C:\Android\Sdk`), and the build uses CMake 3.31.6
    via `mobile/android/local.properties`. See README.md for why.

## Conventions

- **Colours** always come from `useTheme()` tokens. The Cazmire palette: Carbon #171717, Parchment
  #F6F4F1, Carmine #B72133 accent.
- **Type** uses the `type.*` presets and `fonts.*` (Plus Jakarta Sans). Labels and buttons are
  uppercase and tracked.
- **Motion:**
  - built-in `Animated` with `useNativeDriver: true`; no Reanimated;
  - `motion.ease` is `bezier(0.22,1,0.36,1)`, base 650 ms;
  - screens play an exit animation before they navigate (Home's `leave(go)`).
- **Home choreography is tuned with the owner. Keep it.** Layout (redesigned 2026-12-12), top to
  bottom: municipal badges (left) and support/settings (right); greeting and search bar; the
  events banner, centred; the carousel, just above the Show Areas handle. The towns behind the
  badges and the Show Areas cards (logos, covers, shown/hidden, order) are set in Dev's
  Municipalities screen.
  - Search bar intro, then the carousel and the events banner enter together (the banner fades
    down into place; it fades up when it leaves).
  - Show Areas: the greeting and bar stay put; the carousel and banner leave, then the cards rise
    below the bar.
  - Close areas: the cards go, then the carousel and banner come back.
  - Typing: the bar rises (a short hop now), then the carousel and banner leave, then the live
    list. The badges step aside for the back arrow.
  - The carousel cuts off whole cards only, and its drift always restarts from 0 after a pause (a
    mid-lap restart crawls).
- **Code comments** are plain, friendly English that explains the intent.

## Workflow

- Work is done spec → plan → TDD → review, with documents under `mobile/docs/superpowers/` (specs and
  plans).
- Tests: `npx jest` in `mobile/` and `dev/`, `npm test` in `backend/` and `shared/`. Types:
  `npx tsc --noEmit` in each. Use `mobile/test/fakeTiming.ts` to time animations in Jest, because
  native-driver animations finish almost instantly there.
- Test files must not live under `mobile/app/` or `dev/app/`: expo-router would bundle them as
  screens. Home's tests are in `mobile/src/__tests__/`.
- APKs for the phone: `build-apks.ps1`, in a window the owner can see (README.md).
- Commit or push only when the owner asks. The remote is `origin` = github.com/Adizyzy110522/e-laag.
