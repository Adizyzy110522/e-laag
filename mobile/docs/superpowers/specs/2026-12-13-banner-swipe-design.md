# Banner swipe and timing: design

Approved by the owner on 2026-12-13 ("option 1, go ahead and build it").

**Why:** the banner moves between events by sliding up, but it was swiped sideways, which felt
wrong. Events also changed too quickly.

**What:**
- **Swipe up** shows the next event, and **swipe down** the previous one.
  - The events follow the finger: the next one sits below the current one, the previous one above.
  - A short drag springs back. A fast flick or a drag past a quarter of the card's height moves on.
  - Sideways drags no longer change events.
- **Each event shows for 7 s** (it was 6 s).
- **Photos on the banner:** up to the first 3 photos of each event, sharing the 7 s evenly.
  - With 1 photo, it zooms for the whole 7 s.
  - The last photo stays until the next event slides up. The slideshow doesn't loop back to the cover
    on the banner.
  - The event's own page still shows every photo.

**Approach:**
- `KenBurns` gains `loop` (default true). The banner passes false.
- The banner works out each photo's time from the 7 s: the time per photo is `7000 / n`, and the
  crossfade is part of it.
- There's only one sensible way to do this.

**Choices made by Claude:**
- A drag counts as vertical once it has moved 10 px more up or down than sideways.
