# Map Intro & Outro Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the place map's slide-up modal and top-down scan with a red wipe up (the inverted map
appears over the details page), then a scan down (the real map appears), and add a closing sequence: HUD
out, zoom plus fade to black, details page fades in.

**Architecture:**
- `useIntro` drives the opening phases. A new `useOutro` drives the closing phases.
- `IntroScan` draws the band plus a clipped inverted map, using one combined "edge" position for both the
  wipe up and the scan down.
- `PlaceMapModal` becomes a transparent, non-animated modal. It parks the real map (a SurfaceView)
  off-screen via layout while the band wipes up, and puts a black overlay over everything for the close.

**Tech Stack:** Expo SDK 58, React Native 0.88 `Animated` (native driver), `@maplibre/maplibre-react-native`
v11 (`MapRef.getZoom`, `CameraRef.zoomTo`), Jest + `@testing-library/react-native` with fake timers.

**Spec:** `docs/superpowers/specs/2026-11-30-map-intro-outro-design.md`

## Global Constraints

- Opening: wipe up ~900 ms → filled → scan down ~1200 ms → HUD in 700 ms.
- Closing: HUD out ~300 ms → zoom +0.8 and fade to pure black (`#000`) ~700 ms → black fades out ~400 ms.
- No tap-to-skip anywhere.
- The scan down waits for the real map's style, but never more than 1.5 s after opening (`readyCapMs`).
- Back arrow, hardware back and the back gesture all start the closing sequence. Repeated presses are
  ignored.
- Reduce motion: the opening shows the map at once and fades the HUD in over 300 ms. The closing fades the
  HUD out and fades to black and out, with no zoom.
- The real map stays a SurfaceView. Never set `androidView="texture"` on it.
- `PlaceMapModal.web.tsx` is unchanged.
- Expo: check https://docs.expo.dev/versions/v58.0.0/ before using any Expo API (`mobile/AGENTS.md`).

## Review Focus

1. **Back pressed several times quickly:** only one closing sequence runs, and `onClose` fires exactly once.
   *(Task 2 test)*
2. **Back during the wipe up,** before the HUD has appeared: no wait for a HUD exit; the closing goes
   straight to the zoom and fade. *(Task 2 test)*
3. **`getZoom()` rejects or the camera isn't ready:** the closing still completes and `onClose` still
   fires. *(Task 4 test)*
4. **Reopening right after closing:** the intro replays from the wipe up, and no black overlay is left
   behind. *(Task 2 and Task 4 tests)*
5. **Modal unmounted mid-close** (e.g. the user navigates away): timers stop, and `onClose` is not called
   afterwards. *(Task 2 test)*

---

### Task 1: Opening timeline and `useIntro` phases

**Files:**
- Modify: `src/map/intro.ts`
- Modify: `src/components/map/useIntro.ts`
- Test: `src/map/__tests__/intro.test.ts`, `src/components/map/__tests__/useIntro.test.tsx`

**Interfaces:**
- Produces:
  - `INTRO = { readyCapMs: 1500, wipeUpMs: 900, scanMs: 1200, neonFadeMs: 800, hudMs: 700, reducedHudMs: 300 }`
  - `OUTRO = { hudOutMs: 300, fadeMs: 700, zoomDelta: 0.8, revealMs: 400 }`
  - `type IntroPhase = "wipeUp" | "filled" | "scan" | "hud" | "done"`
  - `type OutroPhase = "idle" | "hudOut" | "fade" | "reveal"`
  - `useIntro(visible: boolean, ready?: boolean): { wipe: Animated.Value; progress: Animated.Value; hud: Animated.Value; phase: IntroPhase; neonOn: boolean; stop: () => void }`
    - `wipe` runs 0 → 1 during the wipe up.
    - `progress` runs 0 → 1 during the scan down.
    - `stop()` halts all animations and timers and freezes the current phase. It does not jump to "done".
    - `skip` is removed.

- [ ] **Step 1: Update the tests**
  - `intro.test.ts`: assert both objects exactly, as listed above. Assert
    `INTRO.wipeUpMs + INTRO.scanMs + INTRO.hudMs <= 3000`.
  - `useIntro.test.tsx`: rewrite with the existing `advance` helper and fake timers.
    - `"runs wipeUp → filled → scan → hud → done (map already ready)"`: phase is `"wipeUp"` after
      `advance(0)`, `"scan"` after `advance(900)`, `"hud"` and `neonOn === false` after `advance(1200)`,
      and `"done"` after `advance(700)`.
    - `"holds at filled until the map is ready"`: with `ready=false`, phase is `"filled"` after
      `advance(900)` and still `"filled"` at 1400 ms. After `rerender({ ready: true })` and `advance(0)`
      it's `"scan"`.
    - `"...but never past 1.5 s after opening"`: with `ready=false`, phase is `"scan"` at 1500 ms.
    - `"wipe and scan ease in and out"`: the configs captured with `duration` 900 and 1200 satisfy
      `easing(0.1) < 0.05` and `easing(0.9) > 0.95`.
    - `"stop freezes the intro"`: at 500 ms phase is `"wipeUp"`. After `stop()` and `advance(5000)` it's
      still `"wipeUp"`.
    - Keep these tests, renamed to the new phases: reduced motion (never `"wipeUp"` or `"scan"`; `"done"`
      after 300 ms), not visible stays idle (`"wipeUp"`, no timers running), unmount clears timers, and
      reopening replays (`"wipeUp"` again).
    - Delete the `skip` test.

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest src/map/__tests__/intro.test.ts src/components/map/__tests__/useIntro.test.tsx`
  Expected: FAIL (old constants and phases).

- [ ] **Step 3: Implement**
  - Update `intro.ts` with the values above.
  - In `useIntro`:
    1. Start `wipe` at once with `SWEEP_EASE`.
    2. At `wipeUpMs`, set `"filled"` and start the scan when ready. The existing `begin` and `readyNow`
       pattern still applies, with the cap timer at `readyCapMs` measured from opening.
    3. Run the scan for `scanMs`, then the existing neon-off, `"hud"` and `"done"` logic.
  - The initial phase (before the reduce-motion check resolves) is `"wipeUp"`.
  - Reduce motion: set `wipe` and `progress` to 1, phase `"hud"`, HUD over `reducedHudMs`, then `"done"`.

- [ ] **Step 4: Run them and see them pass** (same command). Expected: PASS.

- [ ] **Step 5: Commit**
  `git commit -m "feat(intro): wipe-up → filled → scan-down timeline, stop() replaces skip"`

---

### Task 2: `useOutro` closing sequence

**Files:**
- Create: `src/components/map/useOutro.ts`
- Test: `src/components/map/__tests__/useOutro.test.tsx`

**Interfaces:**
- Consumes: `OUTRO` and `OutroPhase` from Task 1.
- Produces:
  `useOutro(opts: { visible: boolean; hud: Animated.Value; hudShown: boolean; zoomIn: (durationMs: number) => void; onDone: () => void }): { phase: OutroPhase; black: Animated.Value; close: () => void }`
  - `hudShown` is true when the intro phase is `"hud"` or `"done"`.
  - `black` is the overlay opacity, 0 → 1 → 0.
  - `close()` is a no-op unless the phase is `"idle"`.

- [ ] **Step 1: Write the failing tests** (fake timers; reduce motion mocked false unless stated)
  - `"closes: hudOut → fade → reveal → onDone"`: with `hudShown: true`, `close()` leads to `"hudOut"`.
    After `advance(300)` the phase is `"fade"` and `zoomIn` was called once with `700`. After `advance(700)`
    it's `"reveal"`. After `advance(400)`, `onDone` has been called once.
  - `"no HUD yet: skips the HUD exit"`: with `hudShown: false`, `close()` goes straight to `"fade"`.
  - `"repeated close is ignored"`: calling `close()` three times, then `advance(2000)`, results in `onDone`
    called once and `zoomIn` called once.
  - `"reduced motion: no zoom"`: with reduce motion mocked true, after `close()` and `advance(2000)`,
    `zoomIn` has not been called and `onDone` was called once.
  - `"unmount mid-close never calls onDone"`: `close()`, then `advance(500)`, unmount, then `advance(2000)`:
    `onDone` was not called.
  - `"reopening resets to idle"`: after a full close, `rerender({ visible: false })` then `{ visible: true }`
    leaves the phase `"idle"`, and `close()` works again.

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest src/components/map/__tests__/useOutro.test.tsx`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement `useOutro`**
  Follow `useIntro`'s `timers`, `anims` and `stopAll` pattern.
  - The HUD exit animates `hud` → 0 over `hudOutMs`.
  - The fade runs `black` → 1 over `fadeMs` (`Easing.inOut(Easing.cubic)`), with `zoomIn(fadeMs)` called at
    the start, unless reduce motion is on.
  - The reveal runs `black` → 0 over `revealMs`, then `onDone()`.
  - Under reduce motion, the HUD exit runs together with the fade instead of before it.
  - When `visible` changes: reset `black` to 0, set the phase to `"idle"`, stop everything.

- [ ] **Step 4: Run them and see them pass.** Expected: PASS.

- [ ] **Step 5: Commit**
  `git commit -m "feat(outro): HUD out → zoom + fade to black → reveal"`

---

### Task 3: `IntroScan`: wipe up, then scan down, no skip

**Files:**
- Modify: `src/components/map/IntroScan.tsx`
- Modify: `src/map/style.ts` (export the negative palette)
- Test: `src/components/map/__tests__/IntroScan.test.tsx`, `src/map/__tests__/style.test.ts`

**Interfaces:**
- Consumes: `wipe` and `progress` from Task 1.
- Produces:
  - `IntroScan` props: `{ wipe: Animated.Value; progress: Animated.Value; negative: NegativeMap | null; onNegativeDrawn?: () => void }`.
    `onSkip` is removed. The root is a plain `View` with `pointerEvents="none"`, not a `Pressable`.
  - `negativeColors(isDark: boolean): { land: string; ink: string }` in `style.ts`. `buildNegativeStyle`
    uses it.
- Edge position (the band's centre line, in px; `B` = `BAND` = 280, `H` = window height):
  `edge = wipe.interpolate([0,1] → [H + B/2, -B/2]) + progress.interpolate([0,1] → [-B/2, H + B/2])`
  (`Animated.add`). The inverted map's clip box top is `edge` clamped to `[0, H]`, and its inner view is
  translated by the negative of that clamped value, so the map stays put. The band's `translateY` is `edge`.

- [ ] **Step 1: Update the tests**
  - Remove every `onSkip` prop.
  - Delete the lead-band and lead-cover tests.
  - Keep: no `mixBlendMode`; band height 280 with ≥7 stops; the inverted map is
    `androidView="texture"`, non-interactive, and has a `roads` layer.
  - New tests:
    - `"before opening, nothing covers the details page"`: at `wipe=0` and `progress=0`, the clip box's
      top is `H` (nothing visible).
    - `"mid wipe-up: the inverted map shows below the band only"`: at `wipe=0.5` and `progress=0`, the clip
      box's top equals the band's `translateY`, and both are between 0 and H.
    - `"filled: the inverted map covers the screen and the band is off the top"`: at `wipe=1` and
      `progress=0`, the clip top is `0` and the band's translateY is `-140`.
    - `"scan down: the inverted map stays below the band"`: at `wipe=1` and `progress=0.5`, the clip top
      equals the band's translateY.
    - `"until drawn, the area below the band is the inverted land colour"`: the `intro-cover`
      backgroundColor equals `negativeColors(true).land` (dark), not the theme background.
    - `"it can't be tapped"`: the root `pointerEvents` is `"none"`, and nothing with `onPress` is
      rendered.
  - `style.test.ts`: `negativeColors(true)` returns `{ land: palette.parchment, ink: palette.carbon }`,
    and `negativeColors(false)` returns the reverse.
  - To read interpolated values in tests, use the existing `translateY` helper. `Animated.add` and
    interpolations resolve in the test renderer.

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest src/components/map/__tests__/IntroScan.test.tsx src/map/__tests__/style.test.ts`.
  Expected: FAIL.

- [ ] **Step 3: Implement**
  - Implement the edge maths above.
  - Remove `LEAD_BAND`, `LEAD_DONE_AT`, the lead cover and the lead gradient.
  - Keep the existing carmine band gradient and the cover's fade-out on `onDidFinishRenderingMapFully`.
  - The cover colour is `negativeColors(negative?.isDark ?? isDark).land`, using the theme mode when
    `negative` is null.

- [ ] **Step 4: Run them and see them pass.** Expected: PASS.

- [ ] **Step 5: Commit**
  `git commit -m "feat(intro): band wipes up over the details page, then scans down"`

---

### Task 4: Wire it into `PlaceMapModal`

**Files:**
- Modify: `src/components/PlaceMapModal.tsx`
- Test: `src/components/__tests__/PlaceMapModal.test.tsx`

**Interfaces:**
- Consumes: `useIntro` (Task 1), `useOutro` (Task 2), `IntroScan` (Task 3), `OUTRO.zoomDelta`, and `MapRef`
  from `@maplibre/maplibre-react-native`.

**Changes:**
- **Modal:** `<Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={outro.close}>`.
  The root `View` has no background colour.
- **Real map:**
  - Wrap it in a container with `position: "absolute"`, `top: 0`, `bottom: 0`, and `width` equal to the
    window width.
  - Set `left: parked ? width * 2 : 0`, where `parked = intro.phase === "wipeUp"`. Use layout, not a
    transform: SurfaceView ignores transforms.
  - Give the container `testID="real-map"` and the theme background, so it's opaque once in place.
  - Add `ref={mapRef}` to `<Map>`.
- **Zoom in:**
  `zoomIn = (ms) => mapRef.current?.getZoom().then((z) => cam.current?.zoomTo(z + OUTRO.zoomDelta, { duration: ms })).catch(() => {})`.
- **`useOutro` call:** `useOutro({ visible, hud: intro.hud, hudShown: intro.phase === "hud" || introDone, zoomIn, onDone: onClose })`.
  When closing starts (`outro.phase !== "idle"`), call `intro.stop()` once (in an effect).
- **HUD back arrow:** `onPress={outro.close}`.
- **Black overlay:** the last child, an `Animated.View` with `testID="map-black"`,
  `StyleSheet.absoluteFill`, `#000`, `opacity: outro.black` and `pointerEvents="none"`.
- **Reveal:** when `outro.phase === "reveal"`, stop rendering the real map, the HUD and `IntroScan`. Only
  the black overlay remains while it fades out.
- **Remove:** `IntroScan`'s `onSkip` prop and everything that used `intro.skip`.

- [ ] **Step 1: Update the tests**
  - Add `jest.useFakeTimers()` in `beforeEach`, with `jest.useRealTimers()` in `afterEach`.
  - Add a `finishIntro = () => act(async () => { jest.advanceTimersByTime(4000); })` helper, and replace
    every `fireEvent.press(screen.getByTestId("intro-scan"))` with it. Keep the existing assertions.
  - Add `getZoom: jest.fn().mockResolvedValue(15)` to the `Map` mock via `forwardRef` and
    `useImperativeHandle` (for the real map only), and `zoomTo: jest.fn()` to `mockCamera`.
  - Delete `"tap skips the intro and leaves the HUD"`.
  - New tests:
    - `"opens without a slide, over the details page"`: the `Modal` props include `transparent: true` and
      `animationType: "none"`. Find the modal with `UNSAFE_getByType(Modal)`.
    - `"the real map is parked off-screen during the wipe up, in place after"`: `real-map` `left` is
      greater than 0 at first, and `0` after `advance(900)` with the style finished.
    - `"back arrow: HUD out, zoom in, black, then onClose"`: after `finishIntro()`, press `"Close map"`.
      `onClose` hasn't been called yet. After `advance(300)` and a flush, `zoomTo` was called with
      `(15.8, { duration: 700 })`. After `advance(1100)`, `onClose` was called once.
    - `"hardware back runs the same close"`: call the Modal's `onRequestClose` prop and get the same
      outcome (`onClose` once after `advance(1400)`).
    - `"back mid-intro stops the intro and closes"`: at `advance(400)` (mid wipe up), call
      `onRequestClose`. After `advance(1100)`, `onClose` was called once.
    - `"closing still finishes if getZoom fails"`: `getZoom` rejects; `onClose` is still called once after
      `advance(1400)`.
    - `"at reveal only the black overlay remains"`: after `advance(1000)` into the close, `real-map` and
      `map-hud` are absent and `map-black` is present.

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest src/components/__tests__/PlaceMapModal.test.tsx`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement the changes above.**

- [ ] **Step 4: Run the full suite and the type check**
  Run: `npx jest && npx tsc --noEmit`. Expected: all suites pass, and tsc exits 0.

- [ ] **Step 5: Commit**
  `git commit -m "feat(map): transparent modal, parked real map, zoom-fade close on every back"`

---

### Task 5: Check on the phone

No code. Use the Infinix SMART 8 over USB, with Metro running and `adb reverse tcp:8081 tcp:8081`. Reload
the app (`r` in Metro).

- [ ] **Step 1: Run through the checks:**
  - **Open:**
    - The details page stays visible above the rising band.
    - The inverted map shows below the band.
    - The screen is fully inverted when the band leaves the top.
    - The real map appears above the band as it comes back down, with no pop or flash.
    - The HUD comes in after the scan.
  - **Close** (arrow, hardware back, back gesture):
    - The HUD leaves.
    - The map zooms in toward the screen centre while going black.
    - The details page fades in.
  - **Edge cases:**
    - Close mid-wipe-up and mid-scan.
    - Pan far away, then close: it zooms at the new centre.
    - Spam back.
    - Light and dark mode.
    - Reduce motion (Settings → Accessibility → Remove animations).
- [ ] **Step 2:** If the parked real map hasn't drawn when it moves in (blank flash at "filled"), raise the
  issue with the owner rather than switching to TextureView (that's a spec anti-goal).
- [ ] **Step 3:** Record tuned timings, if any, in `intro.ts`, and commit them with
  `git commit -m "tune(intro): timings from device check"`.
