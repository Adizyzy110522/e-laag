# Home Events Card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fixed card at the top of Home that slideshows through the events happening today.

**Architecture:**
- **Data:** events are data, with a type and sample list in `src/data/`. Pure helpers decide which
  events are on today and where a tap goes.
- **Component:** a self-contained `EventsCard` crossfades between events while its `visible` prop
  is true.
- **Home:** works out today's events on focus, places the card above the greeting, and drives
  `visible` from its existing state (intro settled, idle mode, Areas closed).

**Tech Stack:** Expo SDK 58, React Native `Animated` (native driver), expo-image,
expo-linear-gradient, Jest with @testing-library/react-native 14 (`render` is async).

**Spec:** `mobile/docs/superpowers/specs/2026-12-11-home-events-card-design.md`

## Global Constraints

- **Look:**
  - Colours only from `useTheme()` tokens.
  - Text from `type.*` and `fonts.*`. Labels are uppercase and tracked (`type.label`,
    `type.caption`).
- **Motion:**
  - Built-in `Animated` with `useNativeDriver: true`; no Reanimated.
  - Easing `motion.ease`.
  - The existing Home steps (intro, Areas open and close, typing, grid, back) keep their order
    and timings. Nothing in `run(...)` changes.
- **Data-driven:** no event content in screen code. Events live in `src/data/` (Dev Mode owns
  them later).
- **No events today → no card.** Home then renders and behaves exactly as before.
- **Tests:** in `src/**/__tests__/`, never under `app/`. Time animations with
  `test/fakeTiming.ts`.
- **Comments:** plain, friendly English that explains the intent.
- **Git:** commit only once the owner has said to commit. Commit steps below assume that OK.
- **Checks:**
  - Run from `mobile/`: `npx jest` and `npx tsc --noEmit`.
  - Both are green at the end of every task.

## Review Focus

1. **The app stays open past midnight.** Today's events are worked out again each time Home is
   focused, not only once at launch.
   - Pinned in Task 3 (`refocus recomputes today's events`).
2. **The event's last day still counts as today**, and so does its first day. Local date, not UTC:
   at 7 am Manila time, UTC is still the previous day.
   - Pinned in Task 1 (`eventsToday` boundary tests, plus a local-midnight case).
3. **The list of events changes while the card is showing.** Fewer events arrive, so the current
   index is out of range, and the card must not crash or show a blank.
   - Pinned in Task 2 (`shrinking the list keeps a valid slide`).
4. **Show Areas and typing.** The bar lifts into the card's space, so the card must be untappable
   and fading at once, never tapped mid-fade.
   - Pinned in Task 3 (`card stops taking taps when Areas opens / when typing`).
   - **Check by eye on the device** that the fade-out (`EVENTS.outMs`) clears before the bar
     reaches it.
5. **The next slide's photo isn't loaded yet**, which would fade in a blank. Prefetch every event
   image when the card mounts.
   - Pinned in Task 2 (`prefetches every event image`).

---

### Task 1: Event data and date helpers

**Files:**
- Create: `src/data/events.ts`
- Modify: `src/data/mock.ts` (add sample `events` at the end of the file)
- Test: `src/data/__tests__/events.test.ts`

**Interfaces:**
- Produces, in `src/data/events.ts`:
  - `type LocalEvent = { id: string; title: string; image: string; start: string; end: string; areaId: string; placeId?: string }`
    - `start` and `end` are `"YYYY-MM-DD"`, inclusive. The name avoids the global DOM `Event`.
  - `dateKey(d: Date): string`: the **local** calendar date as `"YYYY-MM-DD"`.
  - `eventsToday(events: LocalEvent[], now: Date): LocalEvent[]`: the events with
    `start ≤ dateKey(now) ≤ end`, in input order. Plain string compare is fine for this format.
  - `eventHref(e: LocalEvent): string`: `/place/<placeId>` if it has a place, else
    `/area/<areaId>`.
  - `eventWhen(e: LocalEvent, now: Date): string`:
    - `"Ends today"` when `end === dateKey(now)`;
    - otherwise `"Until <Mon> <d>"`, e.g. `"Until Jan 20"`;
    - English month abbreviations from a fixed array, so it doesn't depend on the device locale.
- Produces, in `src/data/mock.ts`: `export const events: LocalEvent[]`.

- [ ] **Step 1: Write the failing tests** in `src/data/__tests__/events.test.ts`

```ts
const ev = (over: Partial<LocalEvent>): LocalEvent => ({
  id: "e", title: "T", image: "x", start: "2026-12-10", end: "2026-12-20", areaId: "bato", ...over,
});
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);

test("dateKey uses the local date, zero-padded", () => {
  expect(dateKey(at(2026, 1, 5, 0))).toBe("2026-01-05"); // local midnight
  expect(dateKey(at(2026, 12, 31, 23))).toBe("2026-12-31");
});
test("eventsToday includes the first and last day, excludes the days around", () => {
  const e = ev({});
  expect(eventsToday([e], at(2026, 12, 10, 0))).toEqual([e]);
  expect(eventsToday([e], at(2026, 12, 20, 23))).toEqual([e]);
  expect(eventsToday([e], at(2026, 12, 9, 23))).toEqual([]);
  expect(eventsToday([e], at(2026, 12, 21, 0))).toEqual([]);
});
test("eventsToday keeps input order and handles a one-day event", () => {
  const a = ev({ id: "a" }), b = ev({ id: "b", start: "2026-12-15", end: "2026-12-15" });
  expect(eventsToday([a, b], at(2026, 12, 15)).map((x) => x.id)).toEqual(["a", "b"]);
});
test("eventHref prefers the place, else the area", () => {
  expect(eventHref(ev({ placeId: "bato-2" }))).toBe("/place/bato-2");
  expect(eventHref(ev({}))).toBe("/area/bato");
});
test("eventWhen", () => {
  expect(eventWhen(ev({ end: "2027-01-20" }), at(2026, 12, 15))).toBe("Until Jan 20");
  expect(eventWhen(ev({}), at(2026, 12, 20))).toBe("Ends today");
});
test("sample events: some on today, one past, one future", () => {
  const now = new Date();
  expect(eventsToday(events, now).length).toBeGreaterThanOrEqual(2);
  expect(events.some((e) => e.end < dateKey(now))).toBe(true);
  expect(events.some((e) => e.start > dateKey(now))).toBe(true);
});
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx jest src/data/__tests__/events.test.ts`
Expected: FAIL (cannot find module `../events`).

- [ ] **Step 3: Implement `src/data/events.ts`**, as in the Interfaces block.

- [ ] **Step 4: Add the sample `events` to `src/data/mock.ts`**
  - Make 5 events, dated relative to the current day with a local `addDays(n)` →
    `dateKey(new Date(y, m, d + n))` helper:
    - 3 are on today, including an area-wide "Bato Town Fiesta" that runs about 2 weeks, plus
      one tied to a place;
    - 1 has already ended;
    - 1 starts next week.
  - Images use the file's `img(seed, 900, 500)`.
  - Keep the existing "sample data for development" comment style.

- [ ] **Step 5: Run the tests and check they pass**

Run: `npx jest src/data/__tests__/events.test.ts && npx tsc --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/data/events.ts src/data/mock.ts src/data/__tests__/events.test.ts
git commit -m "feat(events): event data and today's-events helpers"
```

---

### Task 2: `EventsCard` component

**Files:**
- Create: `src/components/home/EventsCard.tsx`
- Test: `src/components/home/__tests__/EventsCard.test.tsx`

**Interfaces:**
- Consumes: `LocalEvent`, `eventWhen` (Task 1).
- Produces:
  - `export const EVENTS = { intervalMs: 5000, fadeMs: 600, inMs: 500, outMs: 200, cardH: 132, minH: 96 } as const`
  - ```ts
    export function EventsCard(props: {
      events: LocalEvent[];
      areaName: (areaId: string) => string;
      visible: boolean;
      delayMs?: number;            // wait before fading in (Home passes CAROUSEL.entryMs)
      height: number;
      opacity?: Animated.WithAnimatedValue<number>; // Home's exit/return fade, multiplied in
      onPick: (e: LocalEvent) => void;
    }): JSX.Element | null
    ```
- **Behaviour:**
  - **No events:** returns `null` when `events` is empty.
  - **Showing and hiding:**
    - `visible` false → true: fade in over `EVENTS.inMs` after `delayMs`.
    - true → false: fade out over `EVENTS.outMs`.
    - While it isn't visible, the outer view has `pointerEvents="none"`.
  - **Layout:** the outer view has `testID="events-card"`, is a `Pressable`, and is `height` tall
    with `radius.md` corners.
    - `accessibilityLabel` is `` `${title}, ${areaName} · ${when}` `` for the slide showing.
    - Content:
      - the photo (expo-image, `contentFit="cover"`);
      - a bottom `LinearGradient` from transparent to `#000000B3` (fixed, because text sits on a
        photo);
      - `type.label` "HAPPENING TODAY";
      - the title in `fonts.bold` 20;
      - `type.caption` `areaName · when`;
      - text in `palette`'s parchment colour (it's on a photo, in both themes).
  - **Slideshow:**
    - With ≥ 2 events: every `EVENTS.intervalMs` while visible, the next slide is laid on top and
      fades from 0 → 1 over `EVENTS.fadeMs`, then becomes the base. It wraps around at the end.
    - Dots (`testID="events-dot"`, the active one at full opacity) sit bottom-right.
    - With 1 event: no timer, no dots.
    - The timer is cleared when `visible` is false or on unmount.
  - **Images:** on mount and whenever `events` changes, `Image.prefetch(events.map((e) => e.image))`.
  - **List changes:** if `events` shrinks below the current index, fall back to index 0.

- [ ] **Step 1: Write the failing tests** (fake timers + `useFakeTiming()` in `beforeEach`; a
  `two`/`three` fixture of `LocalEvent`s titled "A", "B", "C"; `label()` reads
  `screen.getByTestId("events-card").props.accessibilityLabel`)
  - `renders nothing with no events`: `toJSON()` is `null`.
  - `shows the first event with area and date`: label starts with `"A, Bato · "`.
  - `one event: no dots and no change over time`: advance 20 000 ms; label still starts with
    `"A"`; `queryAllByTestId("events-dot")` has length 0.
  - `advances and wraps`:
    - with `three`, `visible` true, advance `intervalMs + fadeMs` → label starts with `"B"`;
    - advance twice more → `"A"`;
    - there are 3 dots.
  - `pauses while hidden`: rerender with `visible={false}`, advance 20 000 ms, rerender visible →
    label still starts with the title it had.
  - `not tappable while hidden`: `visible={false}` → `pointerEvents` is `"none"`.
  - `tap calls onPick with the showing event`: after one advance, press → `onPick` called with the
    "B" event.
  - `shrinking the list keeps a valid slide`: advance to "C", rerender with `two` → label starts
    with `"A"`, and nothing throws.
  - `prefetches every event image`: spy `Image.prefetch` from `expo-image` → called with all three
    image URLs.

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx jest src/components/home/__tests__/EventsCard.test.tsx`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/components/home/EventsCard.tsx`**, as described above.
  - Use one `Animated.Value` for show/hide and one for the top slide's fade.
  - The rendered opacity is `show × (props.opacity ?? 1)`.

- [ ] **Step 4: Run the tests and check they pass**

Run: `npx jest src/components/home/__tests__/EventsCard.test.tsx && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/home/EventsCard.tsx src/components/home/__tests__/EventsCard.test.tsx
git commit -m "feat(home): events card that slideshows through today's events"
```

---

### Task 3: Put the card on Home

**Files:**
- Modify: `app/index.tsx`
  - imports (lines 19–24);
  - the focus effect (lines 214–368);
  - positions (lines 408–475);
  - JSX, with the card placed after the top-right icons (around line 640).
- Test: `src/__tests__/Home.test.tsx` (add tests), and `src/__tests__/HomeNoEvents.test.tsx` (new).

**Interfaces:**
- Consumes: `events` (mock), `eventsToday`, `eventHref` (Task 1); `EventsCard`, `EVENTS`
  (Task 2); `CAROUSEL.entryMs`.
- **Home changes:**
  - **Today's events:** `const [today, setToday] = useState(() => eventsToday(events, new Date()))`.
    The focus effect calls `setToday(eventsToday(events, new Date()))` each time Home gains focus.
  - **Visibility:** `eventsVisible = introSettled && mode === "idle" && !isOpen`.
    - No new animation steps. The card follows these existing states, so it enters with the
      carousel, delayed by `CAROUSEL.entryMs`.
    - It leaves at once when Areas opens or the first character is typed, and returns when they
      do.
  - **Position:**
    - `eventsTop = insets.top + 16 + 28 + 20` (below the icon row).
    - `eventsH = Math.min(EVENTS.cardH, greetTop - 24 - eventsTop)`.
    - Render the card only when `today.length > 0 && eventsH >= EVENTS.minH`, so short screens
      skip it.
    - Absolutely positioned at `top: eventsTop`, `left` and `right` `PAD`.
  - **Props:** `opacity={shown}`, `areaName` from `areas`, and
    `onPick={(e) => leave(() => router.push(eventHref(e)))}`.

- [ ] **Step 1: Write the failing tests**
  - In `src/__tests__/Home.test.tsx`, with a helper
    `const eventsCard = () => screen.getByTestId("events-card")`:
    - `after the intro the events card shows and opens its place or area`: `await home()`;
      `pointerEvents` is `"auto"`; press it, `settle()` → `mockPush` called with a string
      matching `/^\/(place|area)\//`.
    - `card stops taking taps when Areas opens, and comes back when it closes`: press
      "Show areas", `settle()` → `"none"`; `back()`, `settle()` → `"auto"`.
    - `card stops taking taps when typing, and comes back on back`: `type("r")` → `"none"`
      straight away (before `settle`); `back()`, `settle()` → `"auto"`.
    - `refocus recomputes today's events`:
      - `jest.setSystemTime` to a date 60 days ahead (all samples have ended), `refocus()`,
        `settle()` → `queryByTestId("events-card")` is `null`;
      - set it back, `refocus()` → it's there again.
  - In `src/__tests__/HomeNoEvents.test.tsx`:
    - Same router, safe-area and timing setup as `Home.test.tsx`. Copy the minimal parts.
    - `jest.mock("../data/mock", () => ({ ...jest.requireActual("../data/mock"), events: [] }))`.
    - `no events: no card, carousel still works`: after the intro there's no `events-card`, and
      the `home-carousel` `pointerEvents` is `"auto"`.

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx jest src/__tests__/Home.test.tsx src/__tests__/HomeNoEvents.test.tsx`
Expected: the new tests FAIL (no `events-card`). The existing Home tests still PASS.

- [ ] **Step 3: Make the Home changes described above in `app/index.tsx`**

- [ ] **Step 4: Run the full suite and type check**

Run: `npx jest && npx tsc --noEmit`
Expected: all suites PASS (the 364 existing tests plus the new ones), no type errors.

- [ ] **Step 5: Check it on the emulator**
  - Metro reloads the app.
  - Watch the launch: bar intro, then the carousel, then the card fades in.
  - Open and close Areas, type and go back: the card clears before the bar reaches it.
  - Tap the card: you go to the place or area.
  - Wait about 10 s: it crossfades to the next event.
  - Screenshot each step.

- [ ] **Step 6: Commit**

```bash
git add app/index.tsx src/__tests__/Home.test.tsx src/__tests__/HomeNoEvents.test.tsx
git commit -m "feat(home): events card above the greeting"
```
