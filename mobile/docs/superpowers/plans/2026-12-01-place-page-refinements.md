# Place Page Refinements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Smaller amenity icons, a fixed cover+tabs header, swipe between tabs, and a "report changes" button that opens a preset Report screen.

**Architecture:** All Place changes live in `app/place/[id].tsx` (plus a pure `swipeTab` helper in `src/components/place/swipeTab.ts`). The Report screen reads two optional route params.

**Tech Stack:** Expo SDK 58, React Native 0.88 (`PanResponder`, `Animated`), expo-router, Jest + RNTL 14.

**Spec:** `mobile/docs/superpowers/specs/2026-12-01-place-page-refinements-design.md`

## Global Constraints

- No new dependencies; built-in `Animated` (`useNativeDriver: true`), colours from `useTheme()`/`palette`.
- Tests under `mobile/src/`; RNTL 14 async `render` / `act`.
- Keep the page intro (`Reveal` delays), slideshow and gallery working.
- Commands from `mobile/`: `npx jest <path>`, `npx tsc --noEmit`.

## Review Focus

1. **A diagonal or mostly-vertical drag** while scrolling content must not switch tabs — tested in Task 2 (`swipeTab` + claim rule).
2. **Swiping left on Details / right on Images** (no tab that way) stays put — tested in Task 2.
3. **Tapping a bento photo** still opens the gallery (pan responder must not eat taps) — existing PlaceScreen tests stay green.
4. **Report screen opened without params** (from Home) still starts on "New place" with no "About" line — tested in Task 3.
5. **Unknown `type` or `placeId`** in the route: falls back to "New place" / no About line, no crash — tested in Task 3.

---

### Task 1: Smaller amenity icons and the fixed header

**Files:** Modify `mobile/app/place/[id].tsx`; Test `mobile/src/__tests__/PlaceScreen.test.tsx`.

- [ ] **Step 1: Failing tests** (Details tab opened by pressing "Details"):
  - `amenity icons are 18 px`: each `testID="amenity-icon-<key>"` icon has `fontSize` 18 in its flattened style.
  - `the title and tabs stay outside the scrolling area`: `within(getByTestId("place-scroll"))` finds the bento photos but not `"Sample Resort 1"` nor the `"Images"`/`"Details"` tabs; the title and tabs are still on screen.
- [ ] **Step 2: Run** `npx jest src/__tests__/PlaceScreen.test.tsx` → FAIL (no `amenity-icon-*`, no `place-scroll`).
- [ ] **Step 3: Implement.** Amenity icon 18, tile padding 10 / gap 6, `testID` on the icon. Restructure the screen: fixed photo layer of height `spacerH + fadeH`, title in the fade band, tabs row below, then `Animated.ScrollView testID="place-scroll"` with `flex: 1` holding only the tab content. Remove the scroll-driven zoom (keep intro zoom).
- [ ] **Step 4: Run** → PASS; existing PlaceScreen tests still pass.
- [ ] **Step 5: Commit** `feat(place): fixed cover and tabs; smaller amenity icons`.

### Task 2: Swipe between tabs

**Files:** Create `mobile/src/components/place/swipeTab.ts`; Test `mobile/src/components/place/__tests__/swipeTab.test.ts`; Modify `mobile/app/place/[id].tsx`; Test `mobile/src/__tests__/PlaceScreen.test.tsx`.

**Interfaces:** `export type PlaceTab = "images" | "details"`; `export function swipeTab(current: PlaceTab, dx: number, vx: number): PlaceTab`; `export function swipeClaims(dx: number, dy: number): boolean`.

- [ ] **Step 1: Failing tests.** `swipeTab("images", -80, 0) === "details"`; `swipeTab("images", -20, -0.6) === "details"`; `swipeTab("details", 80, 0) === "images"`; `swipeTab("images", 80, 0) === "images"`; `swipeTab("details", -80, 0) === "details"`; `swipeTab("images", -30, -0.1) === "images"`. `swipeClaims(40, 10)` true; `swipeClaims(10, 2)` false; `swipeClaims(40, 35)` false. Screen: spy `PanResponder.create`, call the content responder's `onPanResponderRelease` with `{dx: -120, vx: -0.8}` → "Amenities" is shown; then `{dx: 120}` → bento photos shown again.
- [ ] **Step 2: Run** both test files → FAIL (module missing / tab not switching).
- [ ] **Step 3: Implement** the helper and a `PanResponder` (`onMoveShouldSetPanResponder: (_, g) => swipeClaims(g.dx, g.dy)`, release → `pick(swipeTab(tab, g.dx, g.vx))` when it differs) on the scroll content wrapper. *Built as: release only — a terminated gesture means the native scroll or another responder took over, so it must not switch tabs. Later moved to a wrapper around the whole scroll area so its padding and side margins take swipes too.* Read the current tab through a ref so the responder isn't stale.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(place): swipe sideways to switch tabs`.

### Task 3: Report changes button + preset Report screen

**Files:** Modify `mobile/app/place/[id].tsx`, `mobile/app/report.tsx`, `mobile/src/services/reports.ts`; Tests `mobile/src/__tests__/PlaceScreen.test.tsx`, Create `mobile/src/__tests__/ReportScreen.test.tsx`.

- [ ] **Step 1: Failing tests.**
  - Place: pressing `getByLabelText("Report changes to this place")` calls `router.push({ pathname: "/report", params: { type: "place_update", placeId: "matalom-1" } })`.
  - Report (mock `expo-router` `useLocalSearchParams`, `useRouter`, `useNavigation` with `addListener: () => () => {}`; mock `../services/reports` `sendReport`): with `{ type: "place_update", placeId: "matalom-1" }` → "About: Sample Resort 1" shown; typing a message and pressing send calls `sendReport` with `expect.objectContaining({ type: "place_update", placeId: "matalom-1" })`. With no params → no "About:" text, and send uses `type: "new_place"` without `placeId`. With `{ type: "nonsense", placeId: "nope" }` → no "About:", type `new_place`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Round flag button top-right (mirrors the back button; `MaterialCommunityIcons name="flag-outline"`). Report screen: `useLocalSearchParams<{ type?: string; placeId?: string }>()`, initial `kind` from a valid `type`, `getPlace(placeId)` for the About line, `placeId` passed to `sendReport` when the place exists. `Report` type: `placeId?: string`.
- [ ] **Step 4: Run** → PASS. Then full `npx jest`, `npx tsc --noEmit`, `npx expo export --platform web`.
- [ ] **Step 5: Emulator check:** Details amenities look smaller; scrolling keeps cover+tabs; swipe both ways; flag opens Report on Place update with About line; Home's report button still opens plain Report.
- [ ] **Step 6: Commit** `feat(place): report changes to a place from its page`.
