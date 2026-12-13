# Dev Home Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dev's Home gets a day/night switch, the owner's editable name in place of "Home", a row of
three stats cards, a 2×2 grid of tiles, and a fixed top with only the Recently changed list scrolling.

**Architecture:** A tiny `phoneStore` wraps `expo-sqlite/kv-store`'s sync calls. `ThemeProvider`
gains a remembered light/dark choice and a full-screen fade layer; a `DayNightSwitch` drives it. An
`EditableName` keeps the owner's name on the phone. `StatsRow` replaces `StatsBadge`, with the
storage text helpers moved to `statsText.ts`. Home is rebuilt as a fixed column over one scrolling
list.

**Tech Stack:** Expo SDK 58 / React Native, built-in `Animated` (native driver), `@expo/vector-icons`,
`expo-sqlite/kv-store`, Jest + @testing-library/react-native 14 (`render` is async).

**Spec:** `mobile/docs/superpowers/specs/2026-12-13-dev-home-redesign-design.md`

## Global Constraints

- Dev only (`dev/`); E-Laag untouched. `dev/` never imports `mobile/` app code.
- Colours from `useTheme()` tokens; `type.*` presets; labels and buttons uppercase and tracked.
- Animation: built-in `Animated`, `useNativeDriver: true`, `motion.ease`; no Reanimated.
- Home's stats cards and tiles: `borderRadius: radius.sm` (6), `borderWidth: StyleSheet.hairlineWidth`, `t.border`, on `t.surface`.
- Phone keys: `elaag-dev-name` (the name), `elaag-dev-theme` (`"light"` | `"dark"`; anything else = follow the phone).
- Name: trimmed, at most 24 characters; empty shows the placeholder "Your name" in `t.textDecor`.
- Theme fade: layer in the new background fades in ~300 ms, theme swaps, layer fades out ~350 ms.
- Storage turns `t.accent` at 80% of the ceiling or more; unreadable numbers show "—".
- No tests under `dev/app/`. No commits unless the owner asks; no attribution lines.

## Review Focus

1. A saved theme value that isn't `"light"` or `"dark"` (or a store that throws): Dev follows the phone and the switch still works for the session (pinned in Task 1).
2. Tapping the switch twice quickly: Dev ends in the theme of the last tap and the fade layer doesn't stay on screen (pinned in Task 1).
3. A name of only spaces, or 40 characters: it saves trimmed and cut to 24, and spaces alone bring back the placeholder (pinned in Task 2).
4. The store throws while saving the name: the new name still shows for the session, no crash (pinned in Task 2).
5. Searching with the keyboard up: the fixed top stays, and a place row can still be tapped with the keyboard open (pinned in Task 4).

---

### Task 1: Remembered theme, the fade, and the sun/moon switch

**Files:**
- Create: `dev/src/phoneStore.ts`, `dev/src/components/DayNightSwitch.tsx`
- Modify: `dev/src/theme.tsx`, `dev/jest.setup.js` (the kv-store mock gains `getItemSync`/`setItemSync` on the same map)
- Test: `dev/src/__tests__/theme.test.tsx`, `dev/src/__tests__/DayNightSwitch.test.tsx`

**Interfaces:**
- Produces:
  - `readSetting(key: string): string | null` and `writeSetting(key: string, value: string): void` — sync, never throw (null / no-op on failure).
  - `useThemeMode(): { dark: boolean; setDark(dark: boolean): void }` from `theme.tsx`.
  - `DayNightSwitch()` — no props; reads and sets `useThemeMode()`. testID `day-night`, `accessibilityRole="switch"`, `accessibilityLabel="Night mode"`, `accessibilityState={{ checked: dark }}`; shows an icon with testID `sun` in day and `moon` at night.

- [ ] **Step 1: Write the failing tests** (spy on `RN.useColorScheme` as the existing tests do; spy on `phoneStore.readSetting`/`writeSetting` with `jest.spyOn`):
  - Saved `"dark"` on a light phone → `bg` reads `#171717` on first render (no flash of light).
  - Saved `"sideways"` on a dark phone → `#171717`; on a light phone → `#F6F4F1`.
  - `readSetting` throws → follows the phone, no crash.
  - `setDark(true)` from a Probe button → `bg` becomes `#171717` (use `waitFor`), and `writeSetting` was called with `("elaag-dev-theme", "dark")`.
  - `setDark(true)` then `setDark(false)` straight away → ends `#F6F4F1`, and the layer with testID `theme-fade` is gone (or has opacity 0) once settled.
  - `DayNightSwitch`: in day shows `sun` and `checked: false`; pressing `day-night` → shows `moon` and `checked: true`.
- [ ] **Step 2: Run to see them fail.** `cd dev && npx jest theme DayNightSwitch` → FAIL.
- [ ] **Step 3: Implement.** Read the saved choice synchronously in the provider's `useState` initialiser. `setDark` records the target, fades the `theme-fade` layer (absolute fill, `pointerEvents="none"`, background = the target theme's `background`) to 1 over 300 ms, swaps the theme in the completion callback, then fades to 0 over 350 ms; a second call while fading just retargets. Remove the "Dev has no settings screen" comment. The switch: a pill track (Parchment in day, Carbon at night), a knob sliding with `translateX`, `weather-sunny` / `weather-night` icons (MaterialCommunityIcons) cross-fading by opacity, and two small star dots that fade in at night.
- [ ] **Step 4: Run to see them pass,** then `npx jest` and `npx tsc --noEmit` in `dev/`.

### Task 2: The owner's editable name

**Files:**
- Create: `dev/src/components/EditableName.tsx`
- Test: `dev/src/__tests__/EditableName.test.tsx`

**Interfaces:**
- Consumes: `readSetting`, `writeSetting` (Task 1).
- Produces: `cleanName(raw: string): string` (trim, cut to 24) and `EditableName()` — testIDs `owner-name` (the title Text), `owner-name-input` (the TextInput while editing), `owner-name-edit` (the pencil).

- [ ] **Step 1: Write the failing tests:**
  - Nothing saved → `owner-name` reads "Your name".
  - Saved "Zy" → reads "Zy".
  - Press `owner-name` → `owner-name-input` appears with value "Zy"; change text to "  New Name  " and `submitEditing` → `owner-name` reads "New Name" and `writeSetting` got `("elaag-dev-name", "New Name")`.
  - `blur` also saves.
  - 40 characters → saved and shown as the first 24; "   " → shows "Your name" and saves "".
  - `writeSetting` throws → the new name still shows.
  - `cleanName(" a ")` → "a"; `cleanName("x".repeat(30))` → 24 x's.
- [ ] **Step 2: Run to see them fail.** `npx jest EditableName` → FAIL.
- [ ] **Step 3: Implement** with `type.pageTitle` for both the Text and the TextInput (same size, so nothing jumps), `autoFocus`, `maxLength={24}`, `returnKeyType="done"`, the placeholder colour `t.textDecor`, and a small `pencil-outline` icon after the name in `t.textSecondary`.
- [ ] **Step 4: Run to see them pass,** then the whole dev suite and typecheck.

### Task 3: The stats cards row

**Files:**
- Create: `dev/src/statsText.ts`, `dev/src/components/StatsRow.tsx`
- Delete: `dev/src/components/StatsBadge.tsx`
- Modify: `dev/app/stats.tsx` (import the helpers from `statsText.ts`)
- Test: `dev/src/__tests__/StatsRow.test.tsx`

**Interfaces:**
- Consumes: `Stats`, `storageUsed`, `STORAGE_LIMIT_BYTES` from `shared/stats`.
- Produces:
  - `statsText.ts`: `storageFraction(s: StorageReading | null): string` and `storageIsNearlyFull(s: StorageReading | null): boolean` (moved unchanged), plus `storageUsedGb(s: StorageReading | null): string` ("1.2 GB", or "—").
  - `StatsRow({ stats, onPress }: { stats: Stats | null; onPress(): void })`. Each card is a Pressable calling `onPress`: testIDs `stat-card-live`, `stat-card-installs`, `stat-card-storage`; values `stats-live`, `stats-installs`, `stats-storage`; notes `stats-live-note` ("right now"), `stats-installs-note` ("N downloads"), `stats-storage-note` ("of 10 GB"); the bar's fill `stats-storage-bar`.

- [ ] **Step 1: Write the failing tests** (render `StatsRow` in `ThemeProvider`, light phone; `sampleStats` from the testkit):
  - Values "3", "128", "1.2 GB"; notes "right now", "0 downloads", "of 10 GB"; labels "LIVE", "INSTALLS", "STORAGE" present.
  - `stats: null` → all three values "—".
  - `storage: null` only → `stats-storage` "—", the others numbers.
  - Buckets totalling 8,000,000,000 → `stats-storage` colour `lightTheme.accent`; 7,999,999,999 → not.
  - Pressing each card calls `onPress`.
- [ ] **Step 2: Run to see them fail.** `npx jest StatsRow` → FAIL.
- [ ] **Step 3: Implement** three equal `flex: 1` cards with the card style from Global Constraints: `type.label` label (the LIVE one led by the `t.accent` dot), `type.headline` value, `type.bodySmall` note in `t.textSecondary`; under STORAGE a 4 px bar (track `t.border`, fill `t.text`, or `t.accent` at 80%+). Move the helpers into `statsText.ts`, point `stats.tsx` at it, delete `StatsBadge.tsx`.
- [ ] **Step 4: Run to see them pass,** then the whole dev suite and typecheck.

### Task 4: Home rebuilt

**Files:**
- Modify: `dev/app/index.tsx`, `dev/src/__tests__/Home.test.tsx`

**Interfaces:**
- Consumes: `DayNightSwitch` (Task 1), `EditableName` (Task 2), `StatsRow` (Task 3), `useStats`.
- Produces: Home with testIDs kept: `card-areas`, `card-add`, `card-inquiries`, `card-events`, `inquiry-count`, `search`, `place-row`, `retry`; new `place-list` (the only ScrollView).

- [ ] **Step 1: Update Home's tests first:**
  - Replace the corner tests with the row: `stats-live` "3", `stats-installs` "128", `stats-storage` "1.2 GB"; a failed `getStats` → "—" and the tiles still open; a later failed load (fake timers, 60 s) → "—"; every minute `getStats` again; pressing `stat-card-live` pushes `/stats`.
  - "Home" title text is gone; `owner-name` and `day-night` are present.
  - The tiles no longer show "Towns, logos and covers" (the description lines are gone); "Municipalities", "Add Place", "Inquiries", "Events" still show; each still opens its screen.
  - `place-list` contains every `place-row` (24) and `search` is outside it; `place-list` has `keyboardShouldPersistTaps="handled"`.
  - Pulling `place-list` (`fireEvent(list, "refresh")` via its RefreshControl's `onRefresh`) calls `listPlaces`, `listInquiries` and `getStats` again.
- [ ] **Step 2: Run to see them fail.** `npx jest Home` → FAIL.
- [ ] **Step 3: Rebuild Home:** a non-scrolling `View` (background `t.background`, safe-area top padding) with, in order: a row of the "E-laag: Dev" label and `DayNightSwitch`; `EditableName`; `StatsRow`; the 2×2 tiles (two rows of two `flex: 1` square-ish tiles: icon top-left, `type.sectionTitle` title bottom-left, the Inquiries badge top-right; card style from Global Constraints; `minHeight` 88 with `aspectRatio` dropped below that so tiles shrink first on short phones); the "Recently changed" label and search; then `ScrollView` `place-list` with `flex: 1`, the RefreshControl, the empty/error states and the rows.
- [ ] **Step 4: Run to see them pass,** then the whole dev suite and typecheck.

### Task 5: Check it all, review, and look at it

- [ ] **Step 1:** `cd dev && npx jest && npx tsc --noEmit` → all pass, clean. (No other package changes.)
- [ ] **Step 2:** Final whole-branch review (fresh reviewer on the most capable model), fixes test-first.
- [ ] **Step 3: Emulator check** (Dev's Metro on 8082): screenshot Home in day and night, edit the name, tap the switch twice quickly, scroll the list with the top staying put, search with the keyboard up. Show the owner the screenshots.
- [ ] **Step 4:** Offer the APK rebuild; commit only when the owner asks.
