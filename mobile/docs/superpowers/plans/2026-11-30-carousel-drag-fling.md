# Carousel Drag and Fling — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Home carousel draggable sideways with a momentum fling, without regressing the
entry/exit timing, the whole-card cutoff, the drift-restart fix, or the blink fix.

**Architecture:**
- A second animated position `pos` is added to the native drift inside the wrap:
  `translateX = (drift + pos) mod S − S + offset`.
- `PanResponder` sets `pos` while dragging. Release runs a native `Animated.decay` on `pos`.
- When the drift pauses, its exact progress (`drift.stopAnimation`) is folded into `pos`, and the drift
  restarts from 0.
- JS keeps `posKnown` so the whole-card cutoff can compute card positions as `posKnown + driftNow()`.

**Tech Stack:** React Native 0.88 `PanResponder` and `Animated` (`decay`, `modulo`, `add`, native
driver), Jest with `test/fakeTiming.ts`.

**Spec:** `docs/superpowers/specs/2026-11-30-carousel-drag-fling-design.md`

## Global Constraints

- No new dependencies. Native driver for every animation.
- The drag claims only past 8 px and only when mostly horizontal (`|dx| > |dy|`).
- Fling `deceleration` starts at 0.997.
- No dragging while the carousel is hidden or leaving.
- An exit mid-drag or mid-glide stops it first and plays from the current position. Timing is unchanged.
- **Keep the existing fixes:**
  - the drift restarts from 0 after any pause;
  - the row is blanked during a reposition (no blink);
  - whole cards only;
  - the bar → carousel → content order.
- **Reduce motion:** drag and fling still work; there's no automatic drift.

## Review Focus

1. **Grabbing again mid-glide:** the glide stops where it is, with no jump, and the drag continues from
   there. *(Task 1 test)*
2. **A fling, then Show Areas at once:** the exit plays from where the strip is, and the cards leave whole.
   *(Task 1 test)*
3. **After a fling, the drift resumes at full speed** (a full lap's distance from 0), never a crawl.
   *(Task 1 test)*
4. **Dragging during the entry slide:** allowed; the entry finishes normally. *(Task 1 test)*
5. **Long drags to the left (negative positions):** card positions still wrap correctly.
   *(Task 1 test on `cardXs`)*

---

### Task 1: Drag and fling in `Carousel`

**Files:**
- Modify: `src/components/home/Carousel.tsx`
- Test: `src/components/home/__tests__/Carousel.test.tsx`

**Interfaces:**
- Produces:
  - `DRAG = { claimPx: 8, deceleration: 0.997 }` (exported).
  - `dragClaims(dx: number, dy: number): boolean`: `|dx| > DRAG.claimPx && |dx| > |dy|`.
  - `cardXs(count, S, drift, offset)` is unchanged. Callers pass `posKnown + driftNow()` as `drift`.
  - `PanResponder` handlers spread on the `home-carousel` root.
- **Internal state:**
  - `pos: Animated.Value` (starts at 0);
  - `posKnown` ref (the JS mirror of `pos` whenever it isn't animating);
  - `glide` ref (the running decay);
  - `dragStart` ref.
- **Fold:** pausing the drift is `drift.stopAnimation(d => { posKnown += d; pos.setValue(posKnown); drift.setValue(0); loop = null })`.
  The sum `drift + pos` doesn't change, so nothing moves on screen.
- **Resume:** the existing loop start (`drift` from 0, `driftT0 = now`). Skip it under reduce motion.
- **Handlers:**
  - `onMoveShouldSetPanResponder`: `visible && !leaving && dragClaims(g.dx, g.dy)`.
  - `onPanResponderGrant`: stop the glide, with `pos.stopAnimation(v => posKnown = v)`; fold and pause the
    drift; set `dragStart = posKnown`.
  - `onPanResponderMove`: `pos.setValue(dragStart + g.dx)`.
  - `onPanResponderRelease` / `Terminate`: `posKnown = dragStart + g.dx`.
    - If `|g.vx| > 0.05`: `glide = Animated.decay(pos, { velocity: g.vx, deceleration: DRAG.deceleration, useNativeDriver: true })`.
      On finish, `pos.stopAnimation(v => posKnown = v)`, then resume the drift.
    - Otherwise resume the drift at once.
- **Exit while dragging or gliding:** before computing the exit's hidden set, stop the glide (`pos.stopAnimation`
  → `posKnown`), fold the drift, then compute. Restart nothing until the next entry.
- **Leaving:** a `leaving` ref is true from the exit start until the next entry.
- **Grab-to-stop:** a grant that interrupts a glide sets a `stoppedGlide` flag, and `onPick` is ignored
  for that touch.

- [ ] **Step 1: Write the failing tests** (`useFakeTiming()`)
  - Add a test-local `fakeDecay(value, cfg)`: it finishes 500 ms after `start`, moves the value by
    `cfg.velocity * 300`, and reports `finished: false` on stop. Spy `Animated.decay` with it.
  - Capture the `PanResponder.create` config, as in `AreasHandle.test.tsx`.
  - Tests:
    - `"dragClaims: past 8 px and mostly sideways"`: `(10, 2)` is true, `(5, 0)` is false, `(10, 20)` is
      false, and `(-12, 3)` is true.
    - `"cardXs wraps long drags to the left"`: with `S = 3 * step`, `cardXs(3, S, -10, 0)[0]` equals
      `S - 10 - S`.
    - `"drag moves the strip 1:1 with the finger"`: take the strip translate before, then grant and move
      with `{ dx: 50 }`. The translate has increased by 50.
    - `"touching pauses the drift"`: the loop's `stop` is called on grant (spy `Animated.loop`, as in the
      existing drift-stop test).
    - `"release with speed glides with that speed, then the drift resumes"`:
      - release with `{ dx: 40, vx: 1.2 }`; the captured decay config has `velocity` 1.2,
        `deceleration` 0.997 and `useNativeDriver` true;
      - no new loop before 500 ms;
      - after `advance(600)`, a new loop has started.
    - `"slow release resumes the drift at once"`: release with `{ dx: 40, vx: 0 }`. No decay, and a new
      loop starts within `advance(0)`.
    - `"after a fling the drift runs a full lap from 0 (no crawl)"`: the newly started drift timing
      records a start value of 0 (reuse the "starts" recorder from the existing restart test) and a
      duration of `S / speed * 1000`.
    - `"grabbing mid-glide stops it where it is"`: during a glide (at 200 ms), grant again. The decay's
      `stop` is called, and the strip translate doesn't jump.
    - `"can't be dragged while hidden or leaving"`: with `visible={false}`,
      `onMoveShouldSetPanResponder(_, { dx: 30, dy: 0 })` is false. The same holds right after switching
      to `visible={false}` from visible.
    - `"an exit mid-glide stops the glide and hides by the current position"`:
      - fling, `advance(200)`, then set `visible={false}`;
      - the decay's `stop` is called;
      - the hidden cards equal `hiddenForExit(cardXs(count, S, posKnownExpected, 0), cardW)`, where
        `posKnownExpected` is the fake decay's moved value at stop, which the test can read through
        `stopAnimation`.
    - `"dragging during the entry is allowed and the entry still finishes"`: start visible, `advance(300)`,
      grant, move, release with `vx: 0`, then `advance(2000)`. The `entryMs` timing completed, and the
      slide `offset` part of the translate is 0.

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest src/components/home/__tests__/Carousel.test.tsx`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement the drag and fling** as described in the Interfaces block. Reduce motion skips
  the drift resume and keeps the fling.

- [ ] **Step 4: Run the full suite and the type check**
  Run: `npx jest && npx tsc --noEmit`. Expected: all pass, and tsc exits 0.

- [ ] **Step 5: Commit**
  `git commit -m "feat(carousel): drag and fling with momentum; drift pauses and resumes at full speed"`

---

### Task 2: Check on the phone

No code. Use the Infinix over USB, with Metro running. Press `r` to reload.

- [ ] **Step 1: Run through the checks:**
  - Drag both ways; it stays endless.
  - A quick swipe glides and slows, then the drift continues rightward at its usual speed.
  - Grab mid-glide: it stops in place.
  - A tap opens a place, and a drag doesn't.
  - Fling, then Show Areas at once: the bar → carousel → cards order holds and cards leave whole.
  - Close the areas: no blink.
  - The areas swipe still works.
- [ ] **Step 2:** Tune `DRAG.deceleration` if the glide feels too long or too short, and commit with
  `git commit -m "tune(carousel): fling deceleration"`.
