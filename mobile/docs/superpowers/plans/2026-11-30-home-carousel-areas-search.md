# Home Carousel, Swipe-up Areas, Live Search Index — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an endless, tappable place-photo carousel, a swipe-up "SHOW AREAS" handle with a bobbing
arrow, and a live search index that appears as soon as the user types, to the Home screen.

**Architecture:**
- Three focused components under `src/components/home/`: `Carousel`, `AreasHandle` and `SearchIndex`,
  plus a pure `searchIndex()` function in `src/data/search.ts`.
- `app/index.tsx` keeps the choreography. A single search `mode` (`idle | list | grid`) replaces the
  `searching` / `inResults` pair.
- All motion uses built-in `Animated` with `useNativeDriver: true`. The swipe uses `PanResponder`.

**Tech Stack:** Expo SDK 58, React Native 0.88 (`Animated`, `PanResponder`, `Keyboard`), expo-router,
expo-image, Jest + `@testing-library/react-native`, and the existing `test/fakeTiming.ts` helper.

**Spec:** `docs/superpowers/specs/2026-11-30-home-carousel-areas-search-design.md`

## Global Constraints

- **No new dependencies.** Every animation uses `useNativeDriver: true`.
- **Content comes from data** (`areas`, `places` in `src/data/mock.ts`). Never hard-code place content
  (Dev Mode will own it).
- **Carousel:**
  - one photo per place (`place.images[0]`), shuffled once per app launch;
  - moves rightward endlessly, tap-only (no drag);
  - entry ≈1400 ms, from the left, ease-out braking into the drift; exit ≈700 ms, ease-in to the right;
  - drift 30–40 px/s; cards ≈120 × 160 with a 12 px gap.
- **Areas handle:** Feather `chevron-up` above "SHOW AREAS" that bobs (≈6 px, ≈1.4 s loop) while closed.
  When open: the chevron points down, the label reads "CLOSE AREAS", no bob. Swipe or tap toggles; the
  cards don't follow the finger.
- **Search modes:**
  - **idle → list** on the first character;
  - **list → grid** on Enter;
  - **back from grid → list** (text kept);
  - **back from list → idle**, and so does the keyboard hiding with empty text;
  - **backspacing to empty stays in list mode**, keyboard open.
- **Restore after navigating back:** the list or grid is restored with the keyboard down, and the carousel
  stays hidden until idle.
- **Leaving Home:** the carousel fades with everything else on the shared `exit` value; `leave()` is
  unchanged.
- **Reduce motion:** the carousel doesn't slide or drift; it fades in. The handle doesn't bob.
- **Expo:** read https://docs.expo.dev/versions/v58.0.0/ before using any Expo API.

## Review Focus

1. **Typing while the areas panel is open:** the panel closes and the list shows. *(Task 5 test)*
2. **Back from the list, then typing again before the glide down finishes:** ends in list mode with the bar
   at the top, never stuck halfway. *(Task 5 test)*
3. **Returning from a place opened via the list:** the list is restored and the carousel stays hidden.
   *(Task 5 test)*
4. **Tapping where the carousel was while it's exiting or hidden:** nothing opens. *(Task 2 test)*
5. **Swiping on the handle in list or grid mode:** ignored; the handle isn't interactive outside idle.
   *(Task 5 test)*

---

### Task 1: `searchIndex()`

**Files:**
- Create: `src/data/search.ts`
- Test: `src/data/__tests__/search.test.ts`

**Interfaces:**
- Produces:
  `searchIndex(q: string, areas: Area[], places: Place[]): { areas: Area[]; places: Place[] }`
  - It trims `q` and matches case-insensitively.
  - Areas match on name.
  - Places match on `${name} ${category} ${areaName}`.
  - It caps places at `SEARCH_LIMIT = 20` (exported) and keeps data order.

- [ ] **Step 1: Write the failing tests** (using the real `areas` and `places` from `mock.ts`)
  - `"empty or blank text matches nothing"`: `searchIndex("  ", …)` returns `{ areas: [], places: [] }`.
  - `"area name matches the area and its places"`: for `"matalom"`, `areas` has length 1 with name
    `"Matalom"`, and every place has `areaId === "matalom"`. Check the real area id in `mock.ts` first.
  - `"type matches across areas"`: for `"RESORT"`, every place's category is `"Resort"`, and the places
    come from more than one area.
  - `"caps places at 20"`: for `"sample"`, `places.length` is 20.
  - `"no match"`: `"zzz"` gives empty lists.

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest src/data/__tests__/search.test.ts`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement `searchIndex`.**

- [ ] **Step 4: Run them and see them pass.** Expected: PASS.

- [ ] **Step 5: Commit**
  `git commit -m "feat(search): searchIndex — areas and places matching typed text"`

---

### Task 2: `Carousel`

**Files:**
- Create: `src/components/home/Carousel.tsx`
- Test: `src/components/home/__tests__/Carousel.test.tsx`

**Interfaces:**
- Produces:
  - `CAROUSEL = { entryMs: 1400, exitMs: 700, speed: 36, cardW: 120, cardH: 160, gap: 12 }`
    (`speed` is in px/s).
  - `type CarouselItem = { placeId: string; image: string }`.
  - `carouselItems(places: Place[], random?: () => number): CarouselItem[]`: one item per place, using
    `images[0]`, Fisher–Yates shuffled with `random` (default `Math.random`). It skips places with no
    images.
  - `<Carousel items={CarouselItem[]} visible={boolean} opacity?={Animated.AnimatedNode} onPick={(placeId: string) => void} />`
    - `visible` false → true plays the entry.
    - `visible` true → false plays the exit.
    - `opacity` is multiplied in, for Home's leave fade.
    - The root has `testID="home-carousel"`.
    - Each card is a `Pressable` with `accessibilityLabel` equal to the place id, and `testID="carousel-card"`.
- **Motion:** strip width `S = items.length * (cardW + gap)`. The strip is rendered twice (2 × items).
  - `drift`: a looped linear `Animated.timing` from 0 to S over `S / speed * 1000` ms.
  - `x = Animated.modulo(drift, S) − S + offset`, where `offset` is:
    - entry: from `−windowWidth` to 0 with `Easing.out(Easing.cubic)`;
    - exit: from 0 to `+windowWidth` with `Easing.in(Easing.cubic)`.
  - Its speed fading to zero at the end of the entry is what makes the hand-off to the drift seamless.
  - Reduce motion: `offset` stays 0, the drift doesn't start, and opacity fades 0 → 1 over 300 ms.

- [ ] **Step 1: Write the failing tests** (fake timers, with `useFakeTiming()` from `test/fakeTiming.ts`)
  - `"one item per place, first photo, shuffled deterministically"`:
    - `carouselItems(places, () => 0)` has length `places.length`;
    - each `image` equals its place's `images[0]`;
    - the order differs from data order;
    - two calls with the same `random` give the same order.
  - `"skips places without photos"`.
  - `"renders the strip twice for the endless loop"`: there are `2 * items.length` `carousel-card`
    elements.
  - `"tapping a card picks its place"`: pressing the label `items[0].placeId` calls `onPick` with that id.
  - `"entry: fast in from the left, braking (ease-out), then drift"`: with `visible` going from false to
    true, a captured `Animated.timing` config has `duration` 1400, and its easing satisfies
    `easing(0.2) > 0.4` (fast start). A looping timing with linear easing (`easing(0.5) === 0.5`) is
    started.
  - `"exit: slow to fast (ease-in)"`: with `visible` going from true to false, a captured config has
    `duration` 700 and `easing(0.2) < 0.1`.
  - `"not tappable while hidden or exiting"`: with `visible` false, the root's `pointerEvents` is `"none"`.
  - `"reduced motion: no drift, just a fade"`: with `isReduceMotionEnabled` resolving true, no looping
    timing starts, and the `entryMs` timing isn't used.

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest src/components/home/__tests__/Carousel.test.tsx`. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - Cards use `expo-image` `Image` with `contentFit="cover"`, `borderRadius: radius.sm`, and the theme
    surface colour as the placeholder background.
  - Stop every running animation when `visible` changes and on unmount.

- [ ] **Step 4: Run them and see them pass.** Expected: PASS.

- [ ] **Step 5: Commit**
  `git commit -m "feat(home): endless place-photo carousel — braking entry, accelerating exit"`

---

### Task 3: `AreasHandle`

**Files:**
- Create: `src/components/home/AreasHandle.tsx`
- Test: `src/components/home/__tests__/AreasHandle.test.tsx`

**Interfaces:**
- Produces:
  - `swipeIntent(dy: number, vy: number, open: boolean): "open" | "close" | null`
    - When closed, it returns `"open"` for `dy <= -40` or `vy <= -0.5`.
    - When open, it returns `"close"` for `dy >= 40` or `vy >= 0.5`.
    - Otherwise it returns `null`.
  - `<AreasHandle open={boolean} enabled={boolean} opacity={Animated.AnimatedNode} onToggle={() => void} />`
    - The root has `testID="areas-handle"` and `pointerEvents={enabled ? "auto" : "none"}`, and carries
      the `PanResponder` handlers.
    - Inside is a `Pressable` with `accessibilityLabel` "Show areas" or "Close areas", wrapping the
      chevron and a label with the text "SHOW AREAS" or "CLOSE AREAS".
    - The chevron rotates 0° (closed) → 180° (open) over `motion.base` with `motion.ease`.
    - The bob is a loop: `translateY` 0 → −6 → 0 over 1400 ms, `Easing.inOut(Easing.sin)`. It runs only
      while closed, enabled, and reduce motion is off.
  - The pan responder claims a move when `|dy| > 8` and `|dy| > |dx|`. On release it calls `onToggle()`
    if `swipeIntent(...)` matches the current state.

- [ ] **Step 1: Write the failing tests**
  - `swipeIntent`:
    - `(-50, 0, false)` → `"open"`;
    - `(-10, -0.8, false)` → `"open"`;
    - `(-10, 0, false)` → `null`;
    - `(50, 0, true)` → `"close"`;
    - `(-50, 0, true)` → `null`.
  - `"closed: chevron up, SHOW AREAS, bobbing"`: the text "SHOW AREAS" is present, and an
    `Animated.loop` is started (spy on `Animated.loop`).
  - `"open: CLOSE AREAS, no bob"`: with `open`, "CLOSE AREAS" shows, and the loop is stopped or never
    started.
  - `"tap toggles"`: pressing "Show areas" calls `onToggle` once.
  - `"swipe up opens"`: calling the root's `onResponderRelease` with a `{ dy: -60, vy: 0 }` gesture calls
    `onToggle` once. Read the handlers from `screen.getByTestId("areas-handle").props`.
  - `"disabled ignores touches"`: with `enabled={false}`, `pointerEvents` is `"none"`.

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest src/components/home/__tests__/AreasHandle.test.tsx`. Expected: FAIL.

- [ ] **Step 3: Implement.** Label style: `fonts.semibold`, 14, letterSpacing 0.6 (as today's button).

- [ ] **Step 4: Run them and see them pass.** Expected: PASS.

- [ ] **Step 5: Commit**
  `git commit -m "feat(home): swipe-up areas handle with bobbing arrow"`

---

### Task 4: `SearchIndex` list

**Files:**
- Create: `src/components/home/SearchIndex.tsx`
- Test: `src/components/home/__tests__/SearchIndex.test.tsx`

**Interfaces:**
- Consumes: `searchIndex` (Task 1).
- Produces:
  `<SearchIndex q={string} onPickArea={(areaId: string) => void} onPickPlace={(placeId: string) => void} />`
  - The root is a `FlatList` with `testID="search-index"` and `keyboardShouldPersistTaps="handled"`.
  - It reads `areas` and `places` from `mock.ts`.
  - Rows:
    - **area:** the area name, plus a small "AREA" tag on the right;
    - **place:** the name on line 1, and `${category} · ${areaName}` on line 2 in `t.textSecondary`.
  - Each row has `accessibilityLabel` equal to the name.
  - Empty `q` renders an empty list.
  - Non-empty `q` with no results shows "No matches".

- [ ] **Step 1: Write the failing tests**
  - `"areas come first, then places"`: for `q="matalom"`, the first row's label is "Matalom", and place
    rows follow.
  - `"place row shows type · area"`: for `q="resort"`, the text `"Resort · <area name>"` is present.
  - `"tapping rows picks them"`: pressing "Matalom" calls `onPickArea("matalom")`, and pressing the first
    place calls `onPickPlace(<its id>)`.
  - `"empty text: nothing listed, no 'No matches'"`.
  - `"no match shows 'No matches'"`: `q="zzz"`.

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest src/components/home/__tests__/SearchIndex.test.tsx`. Expected: FAIL.

- [ ] **Step 3: Implement.** Horizontal padding is 32 (Home's `PAD`). Rows are 56 px tall with a
  `t.border` hairline between them.

- [ ] **Step 4: Run them and see them pass.** Expected: PASS.

- [ ] **Step 5: Commit**
  `git commit -m "feat(home): live search index list"`

---

### Task 5: Wire into Home

**Files:**
- Modify: `app/index.tsx`
- Test: `app/__tests__/index.test.tsx` (new)

**Interfaces:**
- Consumes:
  - `Carousel`, `carouselItems`, `CAROUSEL` (Task 2);
  - `AreasHandle` (Task 3);
  - `SearchIndex` (Task 4);
  - `useFakeTiming` (`test/fakeTiming.ts`).

**Changes:**
- **Search mode:**
  - Replace `searching` and `inResults` with `const [mode, setMode] = useState<"idle" | "list" | "grid">("idle")`,
    plus a `modeRef` mirror for callbacks.
  - Keep the module-level `carouselOrder = carouselItems(places)`, computed once.
- **`onChangeText(v)`:** set `q`. If the mode is `"idle"` and `v.trim()` isn't empty, call `toList()`.
  - `toList()` closes the areas panel if it's open, animates `top` to 1 and a new `idx` value (the list
    fade) to 1, and sets the mode to `"list"`.
  - Empty text in list or grid changes nothing.
- **Enter (`submit`):**
  - In list mode with non-empty text: fade `idx` → 0 and `res` → 1, and set the mode to `"grid"`.
  - In idle mode with non-empty text: go straight to the grid, as today.
- **Back** (arrow and the `hardwareBackPress` handler):
  - In grid mode: `res` → 0 and `idx` → 1, mode `"list"`.
  - In list mode: `toIdle()`. It dismisses the keyboard, runs `idx` → 0 and `top` → 0 (a parallel
    animation, `top` delayed 150 ms), clears `q`, and sets the mode to `"idle"`.
  - Otherwise, if the areas panel is open: close it.
- **Interruptible animations:** keep one `searchAnim` ref. Every mode change stops the previous one before
  starting the new one from current values. No `.start()` callback chains.
- **Keyboard:** `Keyboard.addListener("keyboardDidHide")`, registered inside the focus effect and removed
  in its cleanup. If the mode is `"list"` and `q.trim()` is empty, call `toIdle()`.
- **Focus effect:**
  - Restore when `modeRef.current !== "idle"`: keep the mode, set `top` to 1, and set `idx` / `res` to
    match the mode. The keyboard stays down.
  - Otherwise reset as today.
  - **Intro settled:** set `introSettled` true in the `anim.start` callback for both the launch intro and
    the return fade-in; set it false on blur.
- **Carousel:**
  - Rendered between the search bar and the handle: top is the bar's bottom plus 32, centred in the gap,
    full width.
  - `visible = introSettled && mode === "idle" && !isOpen`.
  - `opacity = shown` (the existing exit × appear product).
  - `onPick = (id) => leave(() => router.push(`/place/${id}`))`.
  - Its exit is triggered by `isOpen` or the mode changing, which updates `visible`.
- **AreasHandle:** replaces the old SHOW AREAS `Pressable`, keeping its position (`bottom: insets.bottom + 28`)
  and `opacity = buttonOpacity`. Use `enabled = mode === "idle"` and `onToggle = toggle`.
- **SearchIndex:**
  - Rendered at `resultsTop` with `opacity = idx × outFade`, and `pointerEvents` "auto" only in list mode.
  - Tapping a place calls `leave(() => router.push(`/place/${id}`))`, and tapping an area calls
    `leave(() => router.push(`/area/${id}`))`.
- **Grid:** unchanged, shown only when `mode === "grid"`.

- [ ] **Step 1: Write the failing tests** in `app/__tests__/index.test.tsx`
  - Setup:
    - mock `expo-router`: `useRouter` → `{ push: mockPush }`, and `useFocusEffect` → run the callback in a
      `useEffect`, re-runnable through a `mockRefocus` helper that remounts. If that proves awkward, rule
      on it in the ledger.
    - mock `react-native-safe-area-context` with its jest mock;
    - fake timers and `useFakeTiming()`;
    - reduce motion mocked false.
  - `const settle = () => act(async () => { jest.advanceTimersByTime(6000); })`.
  - Type with `fireEvent.changeText(screen.getByPlaceholderText(<SearchField placeholder>), "res")`.
  - Tests:
    - `"after the intro the carousel shows and is tappable"`: after `settle()`, `home-carousel` has
      `pointerEvents` "auto". Pressing a card calls `mockPush("/place/<id>")` after `settle()`.
    - `"first character: list mode, carousel leaves"`: type `"r"`, then `settle()`. `search-index` is
      present, and the carousel's `pointerEvents` is "none".
    - `"backspace to empty stays in list mode"`: type `"r"`, then `""`, then `settle()`. `search-index` is
      still present.
    - `"keyboard hiding with empty text returns to idle"`: in list mode with empty text, emit
      `keyboardDidHide` (capture the listener from a `Keyboard.addListener` spy). After `settle()`,
      `search-index` is gone and the carousel is tappable.
    - `"Enter shows the grid; back returns to the list"`: type `"resort"`, submit (`fireEvent(input,
      "submitEditing")`), `settle()`, and the grid text "result" is present. Then the hardware back
      handler (captured from a `BackHandler.addEventListener` spy) returns true, and `search-index` is back
      with `q` kept.
    - `"back from the list goes idle"`.
    - `"typing while the areas panel is open closes it"`: press "Show areas", `settle()`, type `"r"`,
      `settle()`. The text "SHOW AREAS" is back (the panel is closed), and `search-index` is present.
    - `"back then type again mid-glide ends in list mode"`: in list mode, back, advance 200 ms, type
      `"b"`, then `settle()`. `search-index` is present and the mode is the list.
    - `"handle ignores touches outside idle"`: in list mode, `areas-handle` has `pointerEvents` "none".
    - `"coming back from a place opened via the list restores the list, carousel hidden"`: type `"r"`,
      `settle()`, press a place row, `settle()` (push called), then `mockRefocus()`. `search-index` is
      present and the carousel's `pointerEvents` is "none".

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest app/__tests__/index.test.tsx`. Expected: FAIL.

- [ ] **Step 3: Implement the changes above.** Remove the old SHOW AREAS `Pressable` and the
  `searching` / `inResults` state.

- [ ] **Step 4: Run the full suite and the type check**
  Run: `npx jest && npx tsc --noEmit`. Expected: all pass, and tsc exits 0.

- [ ] **Step 5: Commit**
  `git commit -m "feat(home): carousel, swipe-up areas and live search index on Home"`

---

### Task 6: Check on the phone

No code. Use the Infinix over USB, with Metro running. Press `r` to reload.

- [ ] **Step 1: Run through the checks:**
  - Cold launch: the carousel enters only after the search bar's intro, fast then braking into a steady
    drift with no jerk.
  - Tapping a photo opens its place, and coming back replays the entry.
  - Swiping up on SHOW AREAS opens the panel and the carousel exits slow then fast. Swipe down, tap and
    back all close it.
  - Typing one letter: the bar rises and the list appears. Backspace to empty keeps it up. Closing the
    keyboard with empty text returns to idle. Enter opens the grid, and back returns to the list, then
    back again to idle.
  - No stutter while typing. Light and dark mode. Reduce motion.
- [ ] **Step 2:** Tune `CAROUSEL` values and bob values if needed, and commit with
  `git commit -m "tune(home): carousel timings from device check"`.
