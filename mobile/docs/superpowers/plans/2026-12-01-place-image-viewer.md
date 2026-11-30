# Place Image Viewer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tap a Place photo to open a full-screen, swipeable gallery with a back button, a counter and a thumbnail strip.

**Architecture:** A self-contained `ImageViewer` component (Modal + two horizontal FlatLists) driven by `index: number | null`. The Place screen's bento photos become pressable and set that index.

**Tech Stack:** Expo SDK 58, React Native 0.88 (`Modal`, `FlatList`, `Animated`), `expo-image`, Jest + `@testing-library/react-native` 14 (async `render`, `act`).

**Spec:** `mobile/docs/superpowers/specs/2026-12-01-place-image-viewer-design.md`

## Global Constraints

- No new dependencies. No Reanimated; built-in `Animated` with `useNativeDriver: true`, `motion.ease`.
- Colours from theme tokens/palette; the viewer background is `palette.carbon` in both themes.
- Tests under `mobile/src/`, never `mobile/app/`. RNTL 14: `await render(...)`, `await act(async () => fireEvent...)`.
- Code comments: plain, friendly English that explains intent.
- Commands from `mobile/`: `npx jest <path>`, `npx tsc --noEmit`.

## Review Focus

1. **A place with a single photo:** viewer opens, counter "1 / 1", swiping does nothing odd — tested in Task 1.
2. **Opening on the last photo:** counter shows "7 / 7" and the list starts there (initialScrollIndex) — tested in Task 1.
3. **Momentum offset that isn't an exact page** (e.g. 1.6 pages): rounds to the nearest page and clamps to the range — tested in Task 1.
4. **Re-opening at a different photo after closing:** counter shows the new photo, not the old one — tested in Task 1.
5. **Android back while the viewer is open:** closes the viewer, not the Place screen — tested in Task 1 (`onRequestClose`).

---

### Task 1: `ImageViewer` component

**Files:**
- Create: `mobile/src/components/ImageViewer.tsx`
- Test: `mobile/src/components/__tests__/ImageViewer.test.tsx`

**Interfaces:**
- Produces: `export function ImageViewer(props: { images: string[]; index: number | null; onClose: () => void }): JSX.Element`.
  testIDs: `image-viewer` (Modal), `image-viewer-list` (photo FlatList), `image-viewer-thumb-<i>` (thumbnails); counter text `"<n> / <total>"`; close button `accessibilityLabel="Close gallery"`.

- [ ] **Step 1: Write the failing tests**

Mock `react-native-safe-area-context` like `src/__tests__/Home.test.tsx`. Use 7 image URLs. Page width = `Dimensions.get("window").width` (call it `W`).

```ts
it("renders nothing visible when index is null", async () => { await render(<ImageViewer images={imgs} index={null} onClose={jest.fn()} />); expect(screen.queryByText(/ \/ 7/)).toBeNull(); });
it("opens at the given photo", async () => { await render(<ImageViewer images={imgs} index={2} onClose={jest.fn()} />); expect(screen.getByText("3 / 7")).toBeTruthy(); });
it("opens on the last photo", async () => { await render(<ImageViewer images={imgs} index={6} onClose={jest.fn()} />); expect(screen.getByText("7 / 7")).toBeTruthy(); expect(screen.getByTestId("image-viewer-list").props.initialScrollIndex).toBe(6); });
it("shows a thumbnail for every photo", async () => { /* index 0 */ imgs.forEach((_, i) => expect(screen.getByTestId(`image-viewer-thumb-${i}`)).toBeTruthy()); });
it("swiping updates the counter", async () => { /* index 0 */ await act(async () => fireEvent(screen.getByTestId("image-viewer-list"), "momentumScrollEnd", { nativeEvent: { contentOffset: { x: W * 4, y: 0 } } })); expect(screen.getByText("5 / 7")).toBeTruthy(); });
it("rounds and clamps an uneven swipe offset", async () => { /* x: W * 1.6 → "3 / 7"; then x: W * 40 → "7 / 7"; then x: -50 → "1 / 7" */ });
it("tapping a thumbnail jumps to that photo", async () => { /* press image-viewer-thumb-5 → "6 / 7" */ });
it("the back button closes", async () => { /* press getByLabelText("Close gallery") → onClose called once */ });
it("Android back closes", async () => { /* fireEvent(getByTestId("image-viewer"), "requestClose") → onClose called once */ });
it("a single photo shows 1 / 1", async () => { /* images=[one], index 0 → "1 / 1", one thumbnail */ });
it("re-opening shows the new photo", async () => { /* rerender index 2 → null → 5; expect "6 / 7" */ });
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx jest src/components/__tests__/ImageViewer.test.tsx`
Expected: FAIL — cannot find module `../ImageViewer`.

- [ ] **Step 3: Implement `ImageViewer` in `src/components/ImageViewer.tsx`**

Follow the spec's "How". Keep the current index in state, reset from `index` whenever it becomes a number. Clamp `Math.round(x / W)` to `[0, images.length - 1]`. Thumbnail press: `listRef.current?.scrollToIndex({ index: i, animated: true })` then set the index. Keep the thumbnail strip in view with `scrollToIndex({ index, viewPosition: 0.5 })` in an effect (wrap in try/catch or use `onScrollToIndexFailed` to avoid crashes before layout).

- [ ] **Step 4: Run to verify they pass**

Run: `npx jest src/components/__tests__/ImageViewer.test.tsx`
Expected: PASS, 11 tests.

- [ ] **Step 5: Commit**

```bash
git add src/components/ImageViewer.tsx src/components/__tests__/ImageViewer.test.tsx
git commit -m "feat(place): full-screen image viewer with swipe and thumbnails"
```

---

### Task 2: Open the viewer from the Place photos

**Files:**
- Modify: `mobile/app/place/[id].tsx` (`Pic` ~line 102, `Bento` ~117-176, `PlaceScreen` ~586+)
- Test: `mobile/src/__tests__/PlaceScreen.test.tsx`

**Interfaces:**
- Consumes: `ImageViewer` from Task 1 (props and testIDs above).

- [ ] **Step 1: Write the failing tests**

Mock: `expo-router` (`useLocalSearchParams: () => ({ id: "matalom-1" })`, `useRouter: () => ({ back: jest.fn(), push: jest.fn() })`), `react-native-safe-area-context` (jest mock), `../components/PlaceMapModal` (`PlaceMapModal: () => null`), `../map/preload` (`preloadMapData: jest.fn()`), `../map/useUserLocation` (`warmUpLocation: jest.fn()`). Use fake timers (the screen has intro animations and a 5 s slideshow). `matalom-1` has 7 photos.

```ts
it("each photo is tappable", async () => { for (let i = 0; i < 7; i++) expect(screen.getByTestId(`place-photo-${i}`)).toBeTruthy(); });
it("tapping a photo opens the viewer at that photo", async () => { await act(async () => fireEvent.press(screen.getByTestId("place-photo-3"))); expect(screen.getByText("4 / 7")).toBeTruthy(); });
it("closing the viewer hides it", async () => { /* open photo 3, press "Close gallery" → queryByText("4 / 7") is null */ });
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx jest src/__tests__/PlaceScreen.test.tsx`
Expected: FAIL — no element with testID `place-photo-0`.

- [ ] **Step 3: Wire it up in `app/place/[id].tsx`**

Give `Pic` an `index` and `onOpen(index)`; wrap the image in a `Pressable` with `testID={\`place-photo-${index}\`}` and `accessibilityLabel={\`Open photo ${index + 1} of ${total}\`}`. `Bento` gets `onOpen` and passes each photo's position in `images`. `PlaceScreen` holds `const [viewer, setViewer] = useState<number | null>(null)` and renders `<ImageViewer images={place.images} index={viewer} onClose={() => setViewer(null)} />`.

- [ ] **Step 4: Run to verify they pass**

Run: `npx jest src/__tests__/PlaceScreen.test.tsx`
Expected: PASS, 3 tests.

- [ ] **Step 5: Whole suite, types, emulator**

Run: `npx jest` then `npx tsc --noEmit` — all pass (36 → 38 suites), `tsc` silent. Also `npx expo export --platform web` still exports.
On the emulator: open a Place, tap a photo, swipe, tap a thumbnail, press the back button and Android back.

- [ ] **Step 6: Commit**

```bash
git add "app/place/[id].tsx" src/__tests__/PlaceScreen.test.tsx
git commit -m "feat(place): tap a photo to open it in the gallery"
```
