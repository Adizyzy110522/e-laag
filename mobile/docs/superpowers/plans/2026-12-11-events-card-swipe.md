# Events Card Swipe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Swipe sideways inside the Home events card to go to the next or previous event, and keep
the automatic slideshow.

**Architecture:**
- **Swipe decision:** a pure helper, `swipeTarget`, decides from the release whether to move on.
- **Drag:** `EventsCard` adds a `PanResponder`, using the carousel's `dragClaims` rule. While
  dragging, it shows the previous, current and next slides in a row, shifted by one
  `Animated.Value`.
- **Release:** the row settles, and then `index` moves.
- **Timer:** the slideshow timer restarts after every swipe.

**Tech Stack:** React Native `Animated` + `PanResponder`, Jest with @testing-library/react-native 14.

**Spec:** `mobile/docs/superpowers/specs/2026-12-11-events-card-swipe-design.md`

## Global Constraints

- **Motion:** `Animated` with `useNativeDriver: true`, and `motion.ease` for the settle (300 ms).
  No Reanimated.
- **No Home changes.** The tuned choreography stays exactly as it is.
- **Tests:** in `src/**/__tests__/`. Use fake timers and `useFakeTiming()`.
- **Git:** no commits. The owner has asked to hold off.
- **Checks:** `npx jest` and `npx tsc --noEmit` from `mobile/` are green at the end.

## Review Focus

1. **A drag starts mid-crossfade.**
   - It must cancel the fade.
   - It must not jump to the event that was fading in, and it must leave no half-faded layer.
   - Pinned: `a drag mid-fade cancels the fade`.
2. **With 2 events, previous and next are the same event.** Wrapping must still land on the other
   event, both ways.
   - Pinned: `two events: either direction lands on the other`.
3. **The card is hidden** (Areas open, or searching) while a drag is in progress. It must settle
   back and not move.
   - Hidden means the pan doesn't claim new drags. **Check by eye on the device.**
4. **A tap right after a swipe** opens the event that is now showing.
   - Pinned: `tap after a swipe opens the new event`.

---

### Task 1: Swipe inside the events card

**Files:**
- Modify: `src/components/home/EventsCard.tsx`
- Test: `src/components/home/__tests__/EventsCard.test.tsx`

**Interfaces:**
- Consumes: `dragClaims(dx: number, dy: number): boolean` from `./Carousel`.
- Produces:
  - `export function swipeTarget(dx: number, vx: number, width: number): -1 | 0 | 1`
    - `1` (next) when `dx < -width / 4` or `vx < -0.5`.
    - `-1` (previous) when `dx > width / 4` or `vx > 0.5`.
    - Otherwise `0`.
  - `EVENTS.settleMs = 300`.
- **Pan handlers:**
  - `onMoveShouldSetPanResponder`: `visible && count > 1 && dragClaims(dx, dy)`.
    - It is created once, so it reads refs.
  - On grant:
    - stop the timer and the fade, and clear `coming`;
    - set `dragging`.
  - On move: `drag.setValue(dx)`.
  - On release or terminate:
    - work out `t = swipeTarget(dx, vx, width)`;
    - animate `drag` to `-t * width` over `settleMs`;
    - then set `index` to `(i + t + count) % count`, reset `drag` to 0, clear `dragging`, and bump
      a `swipes` counter.
    - The slideshow effect lists `dragging` and `swipes` as dependencies, so the 5 s restarts.

- [ ] **Step 1: Write the failing tests** in `EventsCard.test.tsx`
  - Helpers:
    - spy `PanResponder.create`; `pan()` is the last call's config;
    - `drag(dx, vx = 0)` runs grant, then move `dx`, then release `{ dx, vx }`, then
      `advance(EVENTS.settleMs)`.
  - `swipeTarget`:
    - `(-100, 0, 300) → 1`
    - `(100, 0, 300) → -1`
    - `(-40, 0, 300) → 0`
    - `(-20, -0.8, 300) → 1`
    - `(20, 0.8, 300) → -1`
  - `drag left moves to the next event`: three events, `drag(-1000)` → label starts with `"B"`.
  - `drag right on the first wraps to the last`: `drag(1000)` → `"C"`.
  - `short drag springs back`: `drag(-10)` → `"A"`.
  - `swipe restarts the slideshow clock`:
    - `advance(intervalMs - 1000)`, then `drag(-1000)` → `"B"`;
    - `advance(intervalMs - 100)` → still `"B"`;
    - `advance(100 + fadeMs)` → `"C"`.
  - `two events: either direction lands on the other`: `drag(-1000)` → `"B"`; `drag(-1000)` →
    `"A"`; `drag(1000)` → `"B"`.
  - `a drag mid-fade cancels the fade`:
    - `advance(intervalMs + fadeMs / 2)`, then grant;
    - `queryAllByTestId("events-slide")` has no half-faded extra layer. That is, `coming` is
      cleared, so only the drag row's slides are rendered.
    - After a release with dx 0 and the settle, the label is still `"A"`.
  - `pan only claims sideways drags while visible with 2+ events`:
    - `onMoveShouldSetPanResponder` with `{dx: 30, dy: 2}` → `true`;
    - with `{dx: 5, dy: 30}` → `false`;
    - hidden → `false`;
    - one event → `false`.
  - `tap after a swipe opens the new event`: `drag(-1000)`, press → `onPick` with "B".

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx jest src/components/home/__tests__/EventsCard.test.tsx`
Expected: the new tests FAIL (`swipeTarget` isn't exported, there's no pan). The older tests PASS.

- [ ] **Step 3: Implement it** as described in the Interfaces block.
  - While `dragging`, render a row `[prev, cur, next]` at `left: -width / 0 / +width` inside an
    `Animated.View` with `transform: [{ translateX: drag }]`, instead of the base plus top layer.
  - Width comes from `onLayout` on the Pressable, and defaults to `useWindowDimensions().width`.
  - Attach `panHandlers` to the outer `events-card-wrap` view.

- [ ] **Step 4: Run the full suite and the type check**

Run: `npx jest && npx tsc --noEmit`
Expected: all pass, including the 389 existing tests.

- [ ] **Step 5: Check on the emulator**
  - Swipe left and right with `adb shell input swipe`, and take screenshots.
  - A short swipe springs back.
  - The slideshow still advances afterwards.
