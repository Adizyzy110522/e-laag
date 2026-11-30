# Carousel: Drag and Fling — Design

Date: 2026-11-30
Status: Approved 2026-11-30
Size: small change (adds to the Home carousel, `src/components/home/Carousel.tsx`)

## Intent

Let people scroll the Home photo carousel by hand, so they can browse back to a photo they saw or look
ahead, without breaking what's already tuned: the entry and exit timing, the whole-card cutoff, the
steady drift, the areas swipe, and tap-to-open.

**Owner's choice:** option A, "fling with momentum": a quick swipe keeps gliding and slows down, like a
normal list, then the carousel eases back into its drift.

## Behaviour (Claude's proposals, accepted by the owner choosing A)

- **Drag:** a horizontal drag on the carousel moves the strip 1:1 with the finger, in either direction,
  and it stays endless both ways.
  - The carousel claims a touch only when it has moved more than 8 px and mostly sideways, so vertical
    gestures and the areas swipe are unaffected.
- **Touch down:** the drift pauses, and any glide in progress stops where it is.
  - A tap that only stops a glide doesn't open a place, as in normal lists.
- **Tap:** a touch that moves less than 8 px is still a tap and opens the place.
- **Release:** the strip glides with the release speed and slows naturally (momentum), then the drift
  resumes rightward at its usual speed. A slow release with no speed resumes the drift at once.
- **Entry and exit:**
  - The carousel can't be dragged while hidden or leaving.
  - If an exit is triggered mid-drag or mid-glide, the drag or glide stops, and the exit plays from the
    current position.
  - Timing is unchanged.
- **Whole-card cutoff** keeps working: the card positions used for hiding include the dragged and
  glided distance.
- **Reduce motion:** dragging and the fling still work (the user started that motion); there's still no
  automatic drift.

## Constraints

- No new dependencies. Built-in `PanResponder` and `Animated` (native driver) only.
- Don't regress the existing fixes:
  - the drift restarts from 0 after a pause (no crawl);
  - no blink on entry;
  - the bar → carousel → content timing;
  - whole cards only.

## Approaches

- **A. A drag/glide position added to the native drift. (Chosen.)** A second `Animated.Value` (`pos`)
  is added to `drift` inside the wrap: `translate = (drift + pos) mod S − S + offset`.
  - Dragging sets `pos`.
  - Releasing runs `Animated.decay` on `pos` with the native driver.
  - When it settles, the exact value is read back (`stopAnimation`), and the drift's paused progress is
    folded into `pos` before the drift restarts from 0. The visible position never jumps, and the drift
    always runs at full speed.
  - JS keeps the known position (`pos` + elapsed drift) for the whole-card cutoff.
- **B. A horizontal scroll list with auto-scroll.** An endless wrap and a smooth native drift are both
  awkward, and the whole-card cutoff would need redoing. Rejected.
- **C. Gesture Handler plus Reanimated.** Two new dependencies and build setup for one horizontal drag.
  Rejected.

## Left to the builder

- Fling deceleration: start around `0.997` and tune on the device.
- The exact claim threshold: around 8 px.
