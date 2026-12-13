# Downloads and the Update Icon Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatic downloads that follow the user's network rule, a Downloads section in Settings, and an update icon on Home showing whether an update is waiting or downloading.

**Architecture:** Pure decision functions (`updatesLogic.ts`) encode the spec's table. A new `UpdatesProvider` owns settings, network, check timing and the download job. `PlacesProvider` stops refreshing by itself and offers `checkVersion` / `applyUpdate`. Settings and Home read only `useUpdates()`.

**Tech Stack:** Expo SDK 58, React Native `Animated` (native driver), `expo-network`, `expo-image`, `expo-sqlite/kv-store`, Jest + RNTL.

**Spec:** `mobile/docs/superpowers/specs/2026-12-13-downloads-design.md`

## Global Constraints

- Zero cost; no new packages (`expo-network` and `expo-image` are already installed). Read the SDK 58 docs for both before coding.
- Colours from `useTheme()`; `type.*` presets; labels and buttons uppercase and tracked.
- Motion: built-in `Animated`, `useNativeDriver: true`, `motion.ease`; no Reanimated. Colours are never animated: stack the two looks and cross-fade their opacity.
- Home's launch choreography and `popCount` stay unchanged; the update icon is not part of the jump.
- Tests never go under `mobile/app/`. Time animations with `test/fakeTiming.ts`.
- Only the version check runs without the user's network rule. Photos loaded while browsing and the satellite map are out of scope.
- Copy, exactly:
  - prompt title "Use mobile data?";
  - prompt body "This update downloads over mobile data.";
  - prompt buttons "Not now" / "Download";
  - bubble "DOWNLOADING UPDATES · {n}%";
  - accessibility labels "Downloading updates, {n} percent" and "Update available, tap to download".
- Defaults: `{ auto: true, network: "wifi" }`; kv-store key `elaag-downloads`.
- No commits until the owner asks. The plan's commit steps are skipped; leave changes uncommitted.

## Review Focus

1. **The app returns to the front while a download runs.** No second job starts; the progress keeps going up. Test in Task 4.
2. **Automatic Downloads is switched off mid-download.** The running job finishes (it was already allowed); nothing new starts by itself. Test in Task 4.
3. **The saved settings are broken JSON or have unknown values.** The defaults are used, and nothing crashes. Test in Task 1.
4. **Download for Offline while offline.** The status line says the check failed, the button works again, and no spinner is left stuck. Test in Task 4.
5. **A newer version arrives after "Not now".** The icon shakes and glows again (`dismissedVersion` < the new version). Test in Task 4.

---

### Task 1: Decision rules and saved settings

**Files:**
- Create: `mobile/src/data/updatesLogic.ts`, `mobile/src/data/downloadSettings.ts`
- Test: `mobile/src/data/__tests__/updatesLogic.test.ts`, `mobile/src/data/__tests__/downloadSettings.test.ts`

**Interfaces:**
- Produces:
  - `type NetworkRule = "wifi" | "mobile" | "both"`;
  - `type NetworkKind = "wifi" | "mobile" | "none"`;
  - `type DownloadSettings = { auto: boolean; network: NetworkRule }`;
  - `DEFAULT_DOWNLOADS: DownloadSettings`;
  - `networkKind(s: { type?: string; isConnected?: boolean }): NetworkKind`: not connected or `NONE` gives `"none"`; `CELLULAR` gives `"mobile"`; anything else connected gives `"wifi"`;
  - `allowed(rule: NetworkRule, kind: NetworkKind): boolean`;
  - `needsMobilePrompt(rule: NetworkRule, kind: NetworkKind): boolean`: true only when `kind === "mobile" && !allowed(rule, kind)`;
  - `planCheck(o: { auto: boolean; allowed: boolean; updateWaiting: boolean }): "download" | "photos" | "wait"`;
  - `type IconState = "hidden" | "available" | "availableCalm" | "downloading" | "done"`;
  - `iconFor(o: { online: boolean; auto: boolean; allowed: boolean; updateWaiting: boolean; serverVersion: number | null; dismissedVersion: number | null; job: "update" | "photos" | null; justFinished: boolean }): IconState`;
  - in `downloadSettings.ts`: `loadDownloadSettings(): DownloadSettings` and `saveDownloadSettings(s: DownloadSettings): void`. They use a lazy `require("expo-sqlite/kv-store")` inside try/catch, like `themeStorage.ts`.

- [ ] **Step 1: Write the failing tests**
  - `updatesLogic.test.ts`:
    - one `it.each` per row of the spec's table, through `planCheck` and `iconFor`;
    - `networkKind({type:"CELLULAR",isConnected:true})` is `"mobile"`; `"UNKNOWN"` with connected is `"wifi"`; `isConnected:false` is `"none"`;
    - `allowed("wifi","mobile")` is false; `allowed("both","none")` is false;
    - `needsMobilePrompt("mobile","wifi")` is false; `needsMobilePrompt("wifi","mobile")` is true;
    - `iconFor` cases:
      - `job:"photos"` gives `"hidden"`;
      - `justFinished` after an update gives `"done"`;
      - offline gives `"hidden"` even with an update waiting;
      - `dismissedVersion === serverVersion` gives `"availableCalm"`;
      - `dismissedVersion < serverVersion` gives `"available"`;
      - `auto && allowed && updateWaiting && job === null` gives `"hidden"` (the download is about to start; no red flash).
  - `downloadSettings.test.ts` mocks `expo-sqlite/kv-store`:
    - nothing saved gives `{auto:true, network:"wifi"}`;
    - `"{bad"` gives the defaults;
    - `{"auto":false,"network":"cable"}` gives `{auto:false, network:"wifi"}`;
    - save then load round-trips.
- [ ] **Step 2:** Run `npx jest src/data/__tests__/updatesLogic src/data/__tests__/downloadSettings`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement both files per the Interfaces.
- [ ] **Step 4:** Run the same command. Expected: PASS.

### Task 2: PlacesProvider stops refreshing by itself

**Files:**
- Modify: `mobile/src/data/places.tsx`
- Test: `mobile/src/data/__tests__/places.test.tsx`

**Interfaces:**
- Produces, on `usePlaces()`, replacing `refresh`:
  - `checkVersion(): Promise<number | null>`: the backend's version, or null on failure;
  - `applyUpdate(): Promise<{ content: Content; ok: boolean }>`: today's refresh body without the time gate. `ok` is false when the version or content fetch failed. It shares one running job. If the version is no newer, it resolves with the current content and `ok: true`.
- The provider no longer calls anything on mount or on `AppState`. `RECHECK_MS` moves to Task 4.

- [ ] **Step 1: Update the tests**
  - Rewrite the refresh tests to call `latest.applyUpdate()` / `latest.checkVersion()`.
  - Replace "refreshes on return to the front…" with `it("doesn't check or download by itself, on open or on return to the front")`. It mounts the provider, emits `AppState` "active", and expects `versionCalls === 0` and `placeCalls === 0`.
  - Add `it("checkVersion reports the server version without downloading")`: expects `5` and `placeCalls === 0`.
  - Add `it("checkVersion is null when the backend fails")`.
- [ ] **Step 2:** Run `npx jest src/data/__tests__/places`. Expected: FAIL.
- [ ] **Step 3:** Implement. Update callers: `grep -rn "refresh" src app`. Only `app/settings.tsx` uses it; Task 5 replaces that use, so leave Settings compiling by calling `applyUpdate` there for now.
- [ ] **Step 4:** Run `npx jest src/data/__tests__/places src/__tests__/Settings`. Expected: PASS. Adjust the Settings mock (`refresh` becomes `applyUpdate` returning `{content, ok:true}`).

### Task 3: Photo saver skips saved photos and can stop

**Files:**
- Modify: `mobile/src/data/offline.ts`
- Test: `mobile/src/data/__tests__/offline.test.ts`

**Interfaces:**
- `saveAllPhotos(places, prefetch, onProgress, events = [], logos = [], opts: { isSaved?: (url: string) => Promise<boolean>; skip?: ReadonlySet<string>; keepGoing?: () => boolean } = {}): Promise<{ saved: number; failed: number; failedUrls: string[]; stopped: boolean }>`
  - URLs in `skip`, or where `isSaved` resolves true, are left out before counting. `total` counts only the photos still to do.
  - `keepGoing()` is asked before each photo. When it returns false, the saver returns with `stopped: true`.
  - An `isSaved` that throws counts as not saved.
- `photoUrls(places, events, logos): string[]` is exported (the deduplicated list), so the provider can count.

- [ ] **Step 1: Write the failing tests**
  - "skips photos already on the phone and counts only the rest": `isSaved` is true for `"a"`; expects `prefetch` never called with `"a"` and the last progress `(n, n)` with `n` excluding it.
  - "skips urls in the skip set".
  - "stops before the next photo when keepGoing turns false": `keepGoing` is false after the first photo; expects `stopped: true` and `prefetch` called once.
  - "lists the urls that failed".
- [ ] **Step 2:** Run `npx jest src/data/__tests__/offline`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it again. Expected: PASS (existing tests unchanged).

### Task 4: UpdatesProvider

**Files:**
- Create: `mobile/src/data/updates.tsx`
- Modify: `mobile/app/_layout.tsx` (wrap inside `PlacesProvider`)
- Test: `mobile/src/data/__tests__/updates.test.tsx`

**Interfaces:**
- Consumes: Task 1 (all), Task 2 (`checkVersion`, `applyUpdate`, `version`), Task 3 (`saveAllPhotos`, `photoUrls`).
- Produces:
  - `UpdatesProvider` props, all optional, with real defaults:
    - `getNetwork: () => Promise<NetworkKind>` (default: `expo-network` `getNetworkStateAsync` through `networkKind`);
    - `watchNetwork: (cb: (k: NetworkKind) => void) => () => void` (default: `addNetworkStateListener`);
    - `confirmMobile: () => Promise<boolean>` (default: `Alert.alert` with the Global Constraints copy; resolves true on "Download");
    - `prefetch: (url) => Promise<boolean>` (default: `Image.prefetch(url, "disk")`);
    - `isSaved: (url) => Promise<boolean>` (default: `Image.getCachePathAsync(url)` is not null);
    - `settingsStore: { load(): DownloadSettings; save(s): void }`;
    - `now: () => number`.
  - `useUpdates(): { settings: DownloadSettings; setAuto(v: boolean): void; setNetwork(r: NetworkRule): void; icon: IconState; progress: number; status: string; busy: boolean; tapIcon(): void; downloadAll(): void }`:
    - `progress` runs from 0 to 1;
    - `status` is the Settings line, keeping today's texts "Checking for updates…", "Saving photos {d}/{t}…", "Ready for offline", and the failed-photos sentence; plus "Couldn't check for updates. Try again with a connection.";
    - `busy` is true while any job runs.
  - Without the provider (tests of other screens), `useUpdates` returns a still fallback: `icon "hidden"` and no-op actions.
- Behaviour, from the spec:
  - **When it checks:** on mount, and on `AppState` "active" when the last check was at least `RECHECK_MS = 5 * 60_000` ago.
  - **What a check does:** read the network. If it's `"none"`, stop. Otherwise call `checkVersion` and set `serverVersion`. Then act on `planCheck`:
    - `"download"` starts an update job (`applyUpdate`, then photos);
    - `"photos"` starts a photos-only job (skipping the session's failed set);
    - `"wait"` does nothing.
  - **Progress** = (1 + photos done) / (1 + photo total) for update jobs; content counts as the first item. It never goes down.
  - **Jobs:**
    - only one runs at a time, and a second request joins it;
    - `keepGoing` = `allowed(rule, latestKind) || consentedMobile`;
    - after an update or manual job, `justFinished` is true for 1500 ms;
    - failed URLs are added to the in-memory session set; `downloadAll` passes no `skip`.
  - **`tapIcon()`:**
    - when the icon is `"available"`/`"availableCalm"`: if `needsMobilePrompt`, await `confirmMobile()`. On false, set `dismissedVersion = serverVersion`. On true, start an update job with `consentedMobile`.
    - Otherwise it does nothing; the bubble is UI-only, in Task 6.
  - **`downloadAll()`:** the same prompt rule, then an update job that always saves every unsaved photo. Its status messages go to `status`.

- [ ] **Step 1: Write the failing tests** (fake fetchers through a real `PlacesProvider` with test props, a fake network, a fake timer clock). Each `it` names one behaviour:
  - "auto on Wi-Fi with a newer version downloads by itself and reports progress up to 1";
  - "auto on mobile data with Wi-Fi only shows the red icon and downloads nothing";
  - "tapping the red icon on mobile data asks first, and Not now calms the icon": expects `confirmMobile` called, `icon` `"availableCalm"`, `placeCalls === 0`;
  - "a newer version after Not now makes the icon glow again" (Review Focus 5);
  - "Download after the prompt downloads over mobile data and ends with done, then hidden after 1.5 s";
  - "auto off holds everything back until the icon is tapped" (no `placeCalls` after mount; the tap downloads with no prompt on Wi-Fi);
  - "no version change on Wi-Fi fills missing photos quietly (icon stays hidden)";
  - "a photo that failed isn't retried on the next return to the front, but Download for Offline retries it";
  - "losing Wi-Fi mid-download stops before the next photo and shows the red icon";
  - "returning to the front during a download doesn't start a second one" (Review Focus 1);
  - "switching auto off mid-download lets it finish and starts nothing new" (Review Focus 2);
  - "offline: no check, icon hidden";
  - "Download for Offline offline says it couldn't check and is ready again" (Review Focus 4);
  - "settings changes are saved".
- [ ] **Step 2:** Run `npx jest src/data/__tests__/updates`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `updates.tsx`, then wrap the app in `_layout.tsx`.
- [ ] **Step 4:** Run `npx jest src/data` and `npx tsc --noEmit`. Expected: PASS, clean.

### Task 5: Settings → Downloads section

**Files:**
- Modify: `mobile/app/settings.tsx`, `mobile/src/components/brand.tsx`
- Test: `mobile/src/__tests__/Settings.test.tsx`

**Interfaces:**
- Consumes: `useUpdates()` (Task 4).
- Produces, in `brand.tsx`:
  - `Toggle({ value, onChange, label }: { value: boolean; onChange(v: boolean): void; label: string })`: a native-driver sliding knob, track `t.accent` when on and `t.border` when off, `accessibilityRole="switch"`, `accessibilityState={{ checked: value }}`;
  - `Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange(v: T): void })`, extracted from `ThemeSwitch`, which now uses it.

- [ ] **Step 1: Write the failing tests** (mock `../data/updates` with a controllable `useUpdates`):
  - "shows the DOWNLOADS label, the automatic switch, the three network choices and the button": "Wi-Fi only", "Mobile data", "Both", "DOWNLOAD FOR OFFLINE";
  - "the switch calls setAuto(false)";
  - "tapping Both calls setNetwork('both')";
  - "the button calls downloadAll";
  - "shows the status line from useUpdates".
  - Remove the old tests that drove `saveAllPhotos` directly; Task 4 covers them.
- [ ] **Step 2:** Run `npx jest src/__tests__/Settings`. Expected: FAIL.
- [ ] **Step 3:** Implement. The layout follows the spec sketch. Row text is "Automatic downloads" with `type.body`; the label above the choice is "DOWNLOAD USING" with `type.label`.
- [ ] **Step 4:** Run `npx jest src/__tests__/Settings` (and the theme tests, if `ThemeSwitch` has any). Expected: PASS.

### Task 6: Home update icon and bubble

**Files:**
- Create: `mobile/src/components/home/UpdateIcon.tsx`
- Modify: `mobile/app/index.tsx` (inside `icons-wrap`, before the Report to Dev pop; same `pointerEvents`/`idleOnly` hiding in results mode)
- Test: `mobile/src/components/home/__tests__/UpdateIcon.test.tsx`, plus one in `mobile/src/__tests__/` for placement

**Interfaces:**
- Consumes: `useUpdates()` (`icon`, `progress`, `tapIcon`).
- Produces: `UpdateIcon({ ready }: { ready: boolean })`, with `testID="update-icon"`. It renders nothing when `icon === "hidden"`, after its exit fade.
- Animation (all native driver, `motion.ease`):
  - **entrance:** scale 0 → 1.15 → 1. If the icon is visible at launch, the entrance waits until
    Home's top row has landed. `index.tsx` passes a `ready` boolean prop, true once the settings
    icon's pop has finished.
  - **available:** after the entrance, 4 nudges of ±4 px over about 400 ms, then a loop cross-fading the opacity of two stacked looks (a red arrow on clear, and an arrow in `t.onAccent` on a filled `t.accent` circle), about 900 ms each way;
  - **availableCalm:** the red arrow only, no loop;
  - **downloading:** a loop where the arrow drops 4 px while fading to 0.4, then returns;
  - **done:** a check icon, then fade out.
- Bubble:
  - tapping while `"downloading"` toggles it;
  - text `DOWNLOADING UPDATES · ${Math.round(progress*100)}%`;
  - positioned absolutely below the icon, with a small upward pointer, `t.surface` background and `t.border` border;
  - closes 4000 ms after the last progress change, or on a second tap.
  - A tap elsewhere also closes it: Home's root already handles taps, so wire a `closeBubble` via a simple module-level emitter or a prop from `index.tsx`. Implementer's choice; test it.
- Accessibility labels per Global Constraints.

- [ ] **Step 1: Write the failing tests** (mock `useUpdates`; `jest.spyOn(Animated, "timing").mockImplementation(fakeTiming)`):
  - "hidden renders nothing";
  - "available has the label 'Update available, tap to download' and a tap calls tapIcon";
  - "available keeps glowing: the white look's opacity reaches 1 then goes back to 0";
  - "availableCalm doesn't glow";
  - "downloading: a tap shows 'DOWNLOADING UPDATES · 42%' for progress 0.42, and it updates to 43%";
  - "the bubble closes 4 s after the last change";
  - "a second tap closes the bubble";
  - Home placement test: "the update icon sits just left of Report to Dev and isn't counted in the launch jump". It asserts the order of children in `icons-wrap` and that `top-pop-*` ids are unchanged.
- [ ] **Step 2:** Run `npx jest src/components/home/__tests__/UpdateIcon src/__tests__`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite (`npx jest`) and `npx tsc --noEmit`. Expected: all pass, clean.

### Task 7: Emulator check

- [ ] Reload E-Laag on the running emulator (Metro on 8081; `adb -e reverse tcp:8081 tcp:8081`).
- [ ] Settings: the Downloads section renders in light and dark mode. The switch and the choices respond, and survive an app restart.
- [ ] With Automatic Downloads off and the backend version newer than the bundled one (the bundled snapshot is version 0 if the files disagree; otherwise compare with `/v1/version`), Home shows the red icon popping, shaking and glowing. Screenshot it in both themes.
- [ ] Tap it on emulator Wi-Fi: the downloading icon and bubble with % appear, then the check, then nothing.
- [ ] Simulate mobile data (`adb -e shell svc wifi disable`, keeping cellular on): with Wi-Fi only, the red icon and the prompt appear. "Not now" calms it. Re-enable Wi-Fi afterwards.
- [ ] Never edit the owner's data. Only read from the backend.
