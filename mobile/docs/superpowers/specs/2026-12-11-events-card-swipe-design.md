# Home events card: swipe between events — design

Date: 2026-12-11. Size: a small change (short design). It builds on
`2026-12-11-home-events-card-design.md`.

## Intent

The owner wants to scroll through today's events by hand, and **keep the automatic slideshow**.

## What the owner decided

**Swipe inside the card** (option 1). The card stays where it is, and its contents slide under the
finger.

**Not chosen:** a scrolling strip with peeking cards (option 2). It is too close to the earlier
sideways-strip version, which the owner turned down.

## Design

- **Dragging:** a sideways drag moves the current event with the finger, and the neighbour slides in
  from that side.
  - Dragging left brings in the next event; dragging right brings in the previous one.
  - It wraps around at both ends.
- **Letting go:**
  - **Moves on** if the drag went past ¼ of the card's width, or was a flick (speed over
    0.5 px/ms).
  - **Springs back** otherwise.
- **Claiming the drag:** it uses the carousel's rule, `dragClaims`: past 8 px and mostly sideways.
  Mostly vertical moves are ignored.
- **Slideshow:**
  - The automatic crossfade every 5 s stays.
  - A drag stops any timer or fade in progress.
  - After a swipe the full 5 s starts again, whether it moved on or sprang back.
- **Tap:** a tap still opens the event showing. A drag never counts as a tap.
- **No dragging when:** there is 1 event, or the card is hidden.
- **Motion:** `Animated` with the native driver; the settle uses `motion.ease`, ~300 ms.
- **Home itself:** nothing changes.

## Left to the builder

- Card width comes from `onLayout`. Before layout, use the window width.
