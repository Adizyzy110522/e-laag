# Phone-test fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No banner blink after an event switch, one calm photo per banner visit, events findable from Home's search, and no blink on Dev's place editor overscroll.

**Architecture:**
- The banner pure logic (which photo each event shows) goes into a small helper in `EventsCard.tsx`.
- The banner's slides render in one keyed layer, so the landing slide is never remounted.
- Search gains an `events` group in `searchIndex`, and a row kind in `SearchIndex`.
- Dev's editor ScrollView turns off Android's stretch overscroll.

**Tech Stack:** Expo SDK 58, React Native `Animated` (native driver), expo-image, Jest + RNTL 14, `test/fakeTiming.ts`.

**Spec:** `mobile/docs/superpowers/specs/2026-12-13-phone-test-fixes-design.md`

## Global Constraints
- Native-driver `Animated` only; no Reanimated. Colours from `useTheme()`, uppercase tracked labels (`type.label`).
- A view whose transform was native-animated stays tied to an animated value (reset with `setValue`), never swapped for a plain number (Android parks it).
- Test files never under `mobile/app/` or `dev/app/`.
- Banner: `EVENTS.intervalMs` stays 7000; `KEN_BURNS.fadeMs` 900.
- Search: events between towns and places; `SEARCH_LIMIT` (20) applies to events and places separately.
- No commits until the owner asks.

## Review Focus
1. An event with no photos on the banner: shows the calendar tile on every visit, no crash on `% 0`. → Task 2 test.
2. Dev edits arrive while the banner runs (an event's photo list shrinks below its visit count): the photo index wraps, never `undefined`. → Task 2 test (`bannerPhoto` with count beyond length).
3. Search for text matching an ended event: not listed (only events that haven't ended). → Task 1 test.
4. Exactly two events on the banner, dragging: both neighbours render without a duplicate-key warning. → Task 3 test.
5. The banner hidden mid-slide (search opens) then shown: the current slide is centred and has content. → covered by existing "hidden" tests; re-run in Task 3.

---

### Task 1: Events in search

**Files:**
- Modify: `mobile/src/data/search.ts`, `mobile/src/components/home/SearchIndex.tsx`, `mobile/app/index.tsx` (SearchIndex props ~line 629)
- Test: `mobile/src/data/__tests__/search.test.ts`, `mobile/src/components/home/__tests__/SearchIndex.test.tsx`

**Interfaces:**
- Produces: `searchIndex(q, areas, places, events: Event[] = [], now: Date = new Date()): { areas: Area[]; events: Event[]; places: Place[] }`; `SearchIndex` prop `onPickEvent: (eventId: string) => void`.

- [ ] **Step 1: Failing tests** in `search.test.ts`:
  - `"finds events by title, town name and activity title"`
    - an event titled "Bato Sinulog" in `bato` with an activity "Street Dancing";
    - queries `"sinulog"`, `"bato"` and `"dancing"` each return it in `events`.
  - `"leaves out events that have ended"`
    - an event with `end` before `now` doesn't match.

  In `SearchIndex.test.tsx`: `"lists matching events between towns and places, tagged EVENT, and opens one"`
  - row order is area, event, place;
  - the event row shows `"Coming up · Jan 25 · Bato"` and the text `EVENT`;
  - pressing it calls `onPickEvent("e1")`.
- [ ] **Step 2: Run** `cd mobile && npx jest src/data/__tests__/search.test.ts src/components/home/__tests__/SearchIndex.test.tsx`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - Filter with `!eventHasEnded(e, now)`, then match `${title} ${areaName} ${activity titles}`, sliced to `SEARCH_LIMIT`.
  - The row sub-line is `${cardLabel(e, now)} · ${areaName}`.
  - `SearchIndex` reads `events` from `usePlaces()`.
  - Home passes `onPickEvent={(id) => leave(() => router.push(`/event/${id}`))}`.
- [ ] **Step 4: Run** the same command plus `npx tsc --noEmit`. Expected: PASS, clean.

### Task 2: One photo per visit (pure helper)

**Files:**
- Modify: `mobile/src/components/home/EventsCard.tsx`
- Test: `mobile/src/components/home/__tests__/EventsCard.test.tsx`

**Interfaces:**
- Produces: `export const bannerPhoto = (e: Event, visit: number): string | undefined` (`e.images[visit % e.images.length]`, `undefined` when there are none).
- Removes `EVENTS.maxPhotos` and `bannerPhotoMs`.

- [ ] **Step 1: Failing tests:**
  - `"each visit shows the event's next photo, wrapping to the cover"`: images `[1,2,3]`, visits 0..3 give 1, 2, 3, 1.
  - `"an event without photos has no banner photo"`: gives `undefined`.
  - Replace the old timing test (`maxPhotos` / `bannerPhotoMs`) with a check that `EVENTS.intervalMs` is 7000.
- [ ] **Step 2: Run** `npx jest src/components/home/__tests__/EventsCard.test.tsx`. Expected: FAIL (`bannerPhoto` is not exported).
- [ ] **Step 3: Implement** `bannerPhoto`. Delete `maxPhotos` and `bannerPhotoMs`; the old photo-sharing tests go in Task 3.
- [ ] **Step 4: Run** it again. Expected: the helper tests PASS. Slideshow tests that relied on 3 shared photos are rewritten in Task 3.

### Task 3: Banner shows one photo per visit, without the handover blink

**Files:**
- Modify: `mobile/src/components/home/EventsCard.tsx`
- Test: `mobile/src/components/home/__tests__/EventsCard.test.tsx`

**Interfaces:**
- Consumes: `bannerPhoto` (Task 2).
- `Slide` gets a `photos: string[]` prop instead of reading `e.images`.

- [ ] **Step 1: Failing tests** (step timers in 250 ms increments where effects must chain):
  - `"an event shows one photo for its whole 7 s, and its next photo on its next visit"`
    - two events, A with photos `[a1,a2]`;
    - at 6900 ms A still shows `a1`;
    - after two full cycles (A, then B, then A) A shows `a2`.
  - `"the slide that slides up is the same view that stays (no remount at the handover)"`
    - capture the incoming slide's KenBurns host element (`screen.getAllByTestId("events-slide")`, the one whose label is B) mid-slide;
    - after the slide lands, the current slide's element is the same instance (`toBe`).
  - `"a lone event crossfades through its photos every 7 s"`
    - one event with `[a1,a2]`;
    - after about 7000 + 900 ms, `kb-photo-base` shows `a2`.
  - `"with two events, dragging renders both neighbours without duplicate keys"`
    - spy on `console.error`;
    - grant a drag;
    - expect no "same key" error.
  - `"the banner preloads each event's next-visit photo"`
    - expect `Image.prefetch` to be called with `[a2, ...]` after A's first visit.
- [ ] **Step 2: Run** `npx jest src/components/home/__tests__/EventsCard.test.tsx`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - Keep `visits` in a ref, `Record<eventId, number>`. An event's visit count goes up when it stops being current (a landing or a swipe).
  - `Slide` gets `photos = [bannerPhoto(e, visit)]` (an empty list when there are none). With `count === 1` it gets all `e.images` and `photoMs = EVENTS.intervalMs - KEN_BURNS.fadeMs`, with `loop` on.
  - Render the slides as children of `events-drag`, each an `Animated.View`:
    - the **current** slide, key `e.id`, translateY `slideUp → [0, -height]`;
    - the **incoming** slide, key `top.id`, translateY `slideUp → [height, 0]`;
    - while dragging, the neighbours at `±height`: the one below keyed by its id, the one above keyed by its id, or `above-${id}` when it's the same event as below.
  - Keep `testID`s `events-current` (current) and `events-fade` (incoming).
  - `slideUp` is reset to 0 in the existing `useLayoutEffect` once `coming` clears.
  - Prefetch each event's `bannerPhoto(e, visit + 1)` when the events list or the visits change.
- [ ] **Step 4: Run** the whole mobile suite and type check: `npx jest && npx tsc --noEmit`. Expected: all PASS, clean.
- [ ] **Step 5: Emulator check:**
  - Start the emulator and Metro, then force-stop and relaunch E-Laag.
  - Capture frames every 0.3 s across two automatic switches, plus one swipe each way.
  - Expected: no blank or flashing frame at a handover, and each event's photo changes on its next visit.

### Task 4: Dev place editor without the overscroll blink

**Files:**
- Modify: `dev/app/place/[id].tsx` (the ScrollView ~line 236)
- Test: `dev/src/__tests__/placeEditorScroll.test.tsx`

- [ ] **Step 1: Reproduce** on the emulator. Open Dev → a place → Edit, fling past the bottom, and capture frames. Expected: a blank or flashing frame.
- [ ] **Step 2: Failing test** `"the place editor doesn't stretch when scrolled past its end (Android map blink)"`. It renders the screen the way the existing place editor tests do, and expects the editor's ScrollView `overScrollMode` to be `"never"`. Give the ScrollView `testID="place-editor-scroll"`.
- [ ] **Step 3: Run** `cd dev && npx jest src/__tests__/placeEditorScroll.test.tsx`. Expected: FAIL.
- [ ] **Step 4: Implement:** `overScrollMode="never"` on that ScrollView, with a comment saying why.
- [ ] **Step 5: Run** `npx jest && npx tsc --noEmit` in `dev`. Expected: PASS. Then re-check on the emulator: no blank frames.
