# Banner swipe and timing: plan

**Spec:** `mobile/docs/superpowers/specs/2026-12-13-banner-swipe-design.md`. No commits until the owner asks.

## Task 1: `KenBurns` `loop`

- With `loop={false}` the slideshow stops on the last photo.
- **Test:** 3 photos with `loop={false}`. After 3 cycles it is still on photo 3, and there is no `kb-next`.

## Task 2: `EventsCard`

- Set `EVENTS.intervalMs` to 7000.
- Add `EVENTS.maxPhotos = 3`.
- Add `bannerPhotoMs(n) = intervalMs / min(max(n, 1), maxPhotos) - KEN_BURNS.fadeMs`.
  - `n = 1`: 6100. The zoom runs for `photoMs + fade`, which is 7000.
- `Slide` passes `images.slice(0, maxPhotos)` and `loop={false}`.
- **Gestures:**
  - `swipeTarget(dy, vy, height)`: up returns 1.
  - The card claims a drag when `|dy| > 10` and `|dy| > |dx|`.
  - The slides move with `translateY`. Neighbours sit at `d * height`.
- **Tests:**
  - Update the existing swipe tests to use `dy`.
  - A sideways drag isn't claimed.
  - 2 photos: photo 2 shows after 3500.
  - 3 photos: photo 3 stays until the next event slides.
  - 5 photos: the 4th never shows.
