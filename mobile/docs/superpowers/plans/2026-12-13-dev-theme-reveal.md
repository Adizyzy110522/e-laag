# Dev Theme Reveal and No-Blink Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dev's day/night switch spreads the new look out in a circle from the switch with nothing
blanking out, and pages never blink between themes.

**Architecture:** `ThemeProvider` keeps a ref to the app's content view. `setDark(dark, origin?)`
captures it, overlays the picture, swaps colours, captures again, and hands both pictures to a
`ThemeReveal` overlay that grows a clipped circle on the native driver. A `NavigationTheme` wrapper
gives React Navigation Dev's colours and keeps the Android window background in step.

**Tech Stack:** Expo SDK 58, `react-native-view-shot`, `expo-system-ui`, expo-router's
`ThemeProvider`/`DarkTheme`/`DefaultTheme`, built-in `Animated`, Jest + RNTL 14.

**Spec:** `mobile/docs/superpowers/specs/2026-12-13-dev-theme-reveal-design.md`

## Global Constraints

- Dev only. Built-in `Animated`, `useNativeDriver: true`, `motion.ease`, reveal about 650 ms; no Reanimated.
- Colours from `useTheme()` tokens. No tests under `dev/app/`.
- Install packages with `npx expo install react-native-view-shot expo-system-ui` (Expo picks matching versions).
- A failed capture falls back to the existing dip; the screen always comes back live.
- No commits unless the owner asks; no attribution lines.

## Review Focus

1. A capture that throws or never resolves: the switch still changes the colours and no overlay stays on screen (pinned in Task 2; time out a capture after 1 s).
2. Tapping the switch again during a reveal: Dev ends in the last tapped theme (pinned in Task 2).
3. Dev's screen unmounting mid-reveal (sign-out): no state updates after unmount, no stuck overlay (pinned in Task 2).
4. Switching theme then changing page: the page cross-fade passes through the new background, not the old (pinned in Task 1).
5. The switch can't be measured (returns zeros): the circle grows from the top-right corner (pinned in Task 2).

---

### Task 1: No blink between pages

**Files:**
- Create: `dev/src/navigationTheme.tsx`
- Modify: `dev/app/_layout.tsx`, `dev/src/theme.tsx` (the wrapper View gets `backgroundColor: t.background`), `dev/jest.setup.js` (mock `expo-system-ui`; give the `expo-router` mock a pass-through `ThemeProvider` and `DarkTheme`/`DefaultTheme` objects with a `colors` field)
- Test: `dev/src/__tests__/navigationTheme.test.tsx`

**Interfaces:**
- Produces:
  - `navigationThemeFor(t: Theme): NavTheme` — the expo-router `DarkTheme` or `DefaultTheme` (chosen by `t.background === darkTheme.background`) with `colors.background`, `colors.card` = `t.background`, `colors.text` = `t.text`, `colors.border` = `t.border`, `colors.primary` = `t.accent`.
  - `NavigationTheme({ children })` — wraps children in expo-router's `ThemeProvider` with `navigationThemeFor(useTheme())`, and calls `SystemUI.setBackgroundColorAsync(t.background)` whenever `t.background` changes (errors ignored).

- [ ] **Step 1: Write the failing tests:**
  - `navigationThemeFor(lightTheme).colors.background` is `#F6F4F1`, `.dark` false; for `darkTheme` it's `#171717`, `.dark` true; `card` equals `background`; `primary` is the accent.
  - Rendering `NavigationTheme` in `ThemeProvider` on a light phone calls `setBackgroundColorAsync("#F6F4F1")`; after `setDark(true)` it's called with `"#171717"` (use `waitFor`).
  - `setBackgroundColorAsync` rejecting doesn't throw.
  - The `ThemeProvider` wrapper View's background is `#F6F4F1` on a light phone (find it as the parent of a probe).
- [ ] **Step 2: Run to see them fail.** `cd dev && npx jest navigationTheme` → FAIL.
- [ ] **Step 3: Install and implement.** `npx expo install expo-system-ui`. Write the module; wrap `AuthGate` in `NavigationTheme` inside `Shell`; paint the wrapper View.
- [ ] **Step 4: Run to see them pass,** then `npx jest` and `npx tsc --noEmit` in `dev/`.

### Task 2: The circle reveal

**Files:**
- Create: `dev/src/components/ThemeReveal.tsx`, `dev/src/capture.ts`
- Modify: `dev/src/theme.tsx` (`setDark(dark, origin?)`, the content ref, the reveal state), `dev/src/components/DayNightSwitch.tsx` (measures itself and passes its centre), `dev/jest.setup.js` (mock `react-native-view-shot`)
- Copy: `mobile/test/fakeTiming.ts` → `dev/test/fakeTiming.ts` (dev can't import mobile)
- Test: `dev/src/__tests__/theme.test.tsx`, `dev/src/__tests__/ThemeReveal.test.tsx`

**Interfaces:**
- Consumes: `motion` from `theme.tsx`.
- Produces:
  - `capture(ref: RefObject<View>, timeoutMs = 1000): Promise<string>` — `captureRef(ref, { format: "png", result: "tmpfile" })`, rejecting after `timeoutMs`.
  - `useThemeMode(): { dark: boolean; setDark(dark: boolean, origin?: { x: number; y: number }): void }`.
  - `ThemeReveal({ from, to, origin, width, height, onDone }: { from: string; to: string | null; origin: { x: number; y: number }; width: number; height: number; onDone(): void })` — testIDs `theme-reveal-old` (the old picture, full screen) and `theme-reveal-new` (the new picture inside the circle, shown once `to` is set). Grows the circle from scale ~0 to 1 over `motion.base` once `to` arrives, then calls `onDone`.
  - `revealRadius(origin, width, height): number` — distance from the origin to the farthest corner.

- [ ] **Step 1: Write the failing tests** (mock `../capture` per test; spy on `Animated.timing` with `fakeTiming` and fake timers where timing matters):
  - `revealRadius({x:0,y:0}, 300, 400)` is 500; `({x:150,y:200}, 300, 400)` is 250.
  - `setDark(true, {x: 10, y: 10})` → `capture` called twice; `theme-reveal-old` appears; once both resolve, `theme-reveal-new` appears; after 650 ms both are gone and `bg` reads `#171717`; `writeSetting` got `("elaag-dev-theme", "dark")`.
  - The first `capture` rejects → falls back to the dip: `theme-fade` shows, `bg` ends `#171717`, no `theme-reveal-*` remains.
  - The second `capture` rejects → the colours are already dark; the overlay is removed and `bg` stays `#171717`.
  - A tap to light while a reveal to dark is running → after everything settles, `bg` is `#F6F4F1` and no overlay remains.
  - Unmounting mid-reveal → no React "state update on an unmounted component" warning (spy on `console.error`) and no throw.
  - `DayNightSwitch`: pressing it calls `setDark` with an origin at the switch's centre from `measureInWindow` (mock it to `(100, 50, 58, 30)` → `{x: 129, y: 65}`); a measurement of zeros passes no origin.
- [ ] **Step 2: Run to see them fail.** `npx jest theme ThemeReveal DayNightSwitch` → FAIL.
- [ ] **Step 3: Install and implement.** `npx expo install react-native-view-shot`.
  - **`ThemeProvider`:** wrap children in a `View` ref'd for capture; overlays render as siblings outside it. A `setDark` call during a reveal only updates the target; the reveal's `onDone` checks the target against the shown colours and starts another reveal if they differ. A missing origin means the top-right corner (`width - 40`, `insets.top + 30`).
  - **`ThemeReveal`:**
    - The old picture is a full-screen `Image`.
    - The circle is a `View` of size `2r` centred on the origin, with `borderRadius: r`, `overflow: "hidden"`, and a native `scale` from 0.001 to 1.
    - Inside it, a `View` the same size, scaled by `Animated.divide(1, scale)`, holds the new picture at offset `(r - origin.x, r - origin.y)`.
- [ ] **Step 4: Run to see them pass,** then `npx jest` and `npx tsc --noEmit` in `dev/`.

### Task 3: Rebuild, look, review

- [ ] **Step 1:** Rebuild the Dev development build on the emulator (`cd dev && npx expo run:android`, Metro on 8082) since both packages add native code. Expected: Dev opens.
- [ ] **Step 2: Emulator check:** tap the switch both ways and screenshot mid-reveal (the circle visible); change pages in night mode and confirm no light blink; flip quickly twice.
- [ ] **Step 3:** Final whole-branch review (fresh reviewer, most capable model), fixes test-first.
- [ ] **Step 4:** Offer the APK rebuild; commit only when asked.
