# Home top row pop-in: plan

**Spec:** `mobile/docs/superpowers/specs/2026-12-13-top-row-pop-design.md`. No commits until the owner asks.

## Task 1: `src/components/home/topPop.ts`

**Exports:**
- `TOP_POP = { rise: 14, overshoot: 3, itemMs: 420, staggerMs: 90, maxMs: 1000 }`.
- `popTiming(n)`, which returns `{ staggerMs, totalMs }`.
  - The stagger is shrunk so that `(n - 1) * stagger + itemMs <= maxMs`.
- `popStyle(v, i, n)`, an animated `{ opacity, transform: [{ translateY }] }`.

**Tests:**
- Total for 5 items: 780.
- For many items, the total is at most 1000.
- At `v = 0`, every item is at +14 with opacity 0. At `v = 1`, it is at 0 with opacity 1.
- Item 0 is in place before the last item starts. Check by `__getValue` at a mid value.

## Task 2: Home wiring

**Changes:**
- `Badges` takes an optional `pop(i)` style for each badge.
- Home wraps support and settings in their own `Animated.View`s, popping in at indexes `n` and `n + 1`.
- The wraps lose the `ctl` factor: their opacity is only `shown × idleOnly`.
- The launch `ctl` timing uses `popTiming(n).totalMs`.

**Test** (`HomeTopPop.test.tsx`, its own file, so its first render is a launch):
- Before the intro, `top-pop-*` items sit below their spot and are transparent.
- After it, every item is at 0 with opacity 1.
