# E-Laag — project context for Claude Code

E-Laag ("laag" = Cebuano/Bisaya for going out or a trip) is a **free, non-commercial**, offline-first
tour guide app for Leyte, branded "Cazmire Creates". The app is in `mobile/`. Setup steps are in
`README.md`.

Before writing Expo code, read the versioned docs at https://docs.expo.dev/versions/v58.0.0/
(`mobile/AGENTS.md`).

## Decisions that shape the code

- **Zero cost is a hard requirement.** Use free and open services only.
  - The satellite layer uses Esri World Imagery, which is fine while the app is free.
  - If monetization ever comes up, flag that it must be revisited (fallback: Sentinel-2 Cloudless 2016,
    CC BY 4.0).
- **Offline first.** The Region 8 map, roads and towns are bundled in `mobile/assets/map/`.
- **E-Laag Dev Mode is planned** after the consumer app: an admin side to add, edit and delete areas
  and places and set their images, with changes reaching every user.
  - So build consumer features data-driven, from the `Place`/`Area` data in `src/data/`. Never
    hard-code content Dev Mode will own (images, area lists, greeting phrases).
  - Data is sample/mock today, with picsum images. Real photos are being collected.
- **Planned backend (not built yet):** a Cloudflare Worker with D1 and R2, and offline caching through
  expo-sqlite and expo-file-system.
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
- **Home choreography is tuned with the owner. Keep it.**
  - Search bar intro, then the carousel enters.
  - Show Areas: the carousel leaves as the bar lifts, then the cards rise.
  - Close areas: the cards go, then the carousel enters as the bar settles.
  - Typing: the bar rises, then the carousel leaves, then the live list.
  - The carousel cuts off whole cards only, and its drift always restarts from 0 after a pause (a
    mid-lap restart crawls).
- **Code comments** are plain, friendly English that explains the intent.

## Workflow

- Work is done spec → plan → TDD → review, with documents under `mobile/docs/superpowers/` (specs and
  plans).
- Tests: `cd mobile && npx jest`. Types: `npx tsc --noEmit`. Use `test/fakeTiming.ts` to time animations
  in Jest, because native-driver animations finish almost instantly there.
- Test files must not live under `mobile/app/`: expo-router would bundle them as screens. Home's tests
  are in `mobile/src/__tests__/`.
- Commit or push only when the owner asks. The remote is `origin` = github.com/Adizyzy110522/e-laag.
