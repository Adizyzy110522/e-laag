# Live banner and zoom slideshow: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** a shared zoom-and-crossfade slideshow (`KenBurns`), used by:
- the Home banner, where events now slide up every 6 s;
- the Event page, which also gets a header that scrolls only partly and a title on the left;
- the Place page cover.

**Spec:** `mobile/docs/superpowers/specs/2026-12-13-live-banner-and-slideshow-design.md`

## Global constraints

- **Motion.** `Animated` with `useNativeDriver: true`.
- **Timing in tests.** Time animations with `test/fakeTiming.ts`.
- **Commands.** Tests: `cd mobile && npx jest`. Types: `npx tsc --noEmit`.
- **Commits.** None until the owner asks.

## Review focus

1. **The photo list changing mid-slideshow** (Dev edits arrive). It restarts at the cover with no
   index out of range. Test in Task 1.
2. **A banner swipe in the middle of a slide-up.** It must not leave two events stacked. Covered by
   the existing swipe tests, which must still pass.
3. **An event with no photos.** The calendar tile shows, and nothing animates or crashes. Test in
   Task 1.
4. **A short Event page that can't scroll far.** The header must never leave a gap above it.
   `translateY` is clamped to `[-(full - pinned), 0]`. Test in Task 3.
5. **Hidden banner** (Show Areas or typing). Its slideshow timers stop. Test in Task 2.

---

### Task 1: `KenBurns` (`src/components/KenBurns.tsx`)

**Props:**

```ts
{
  images: string[];
  photoMs: number;
  active: boolean;
  icon?: string;
  category?: string;
  style?: ViewStyle;
  testID?: string;
}
```

**Exports:** `KEN_BURNS = { zoom: 1.08, fadeMs: 900 }`.

**Layers:**
- The base layer has testID `kb-base`; the incoming layer has testID `kb-next`.
- Each layer is a `PlacePhoto` inside an `Animated.View` that is scaled.

**Tests** (`src/components/__tests__/KenBurns.test.tsx`, with fake timers and fake timing):
- It shows the first photo.
- After `photoMs`, `kb-next` shows photo 2. After `fadeMs` more, the base is photo 2 and there is no
  `kb-next`.
- It wraps back to the first photo after the last.
- One photo: no `kb-next` ever. No photos: the fallback tile shows.
- `active={false}`: nothing advances.
- Changing `images` goes back to the first photo of the new list.

### Task 2: Home banner (`src/components/home/EventsCard.tsx`)

**Constants:**
- `EVENTS.intervalMs` becomes 6000.
- `fadeMs` is renamed to `slideMs`, at 700.
- New: `EVENTS.photoMs = 3000`.

**Slide-up:**
- The incoming layer (testID kept as `events-fade`) has `translateY` running from `height` to 0.
- The current slide's `translateY` runs from 0 to `-height`. Both are driven by one value.

**Slides:** each `Slide` renders `KenBurns`, with `active` true only for the current or incoming
event and only while the banner is visible.

**Tests:**
- Update the existing tests from `fadeMs` to `slideMs`.
- New: mid-slide, the incoming layer's `translateY` interpolation output is `[height, 0]`.
- New: hidden → `KenBurns` is not active (its `active` prop is false).

### Task 3: Event page header (`app/event/[id].tsx`)

**Constants:** `EVENT_HEADER = { full: 0.46, pinned: 0.34 }`.

**Layout:**
- The header is absolutely positioned above the `Animated.ScrollView`.
- Its `translateY` is `scrollY.interpolate({ inputRange: [0, full - pinned], outputRange: [0, -(full - pinned)], extrapolate: "clamp" })`.
- The content gets top padding equal to `full`.

**Photos and title:**
- `KenBurns` with `photoMs` 5000.
- The title block is bottom-left: left-aligned text with `paddingHorizontal` 24.

**Tests** (`EventScreen.test.tsx`):
- The header's translateY interpolation has the clamp and the outputs above.
- The title's style has `textAlign` that is not "center".
- The slideshow shows the first photo.
- Keep the existing tests green.

### Task 4: Place cover (`app/place/[id].tsx`)

Replace the `slide` interval and `PlacePhoto` with `KenBurns` (`photoMs` 5000).

**Test** (`PlaceScreen.test.tsx`): the cover advances to the second photo after 5 s plus the fade.

### Task 5: Emulator walkthrough

Check the Home banner, an Event page (scroll and the pinned header) and a Place page.
