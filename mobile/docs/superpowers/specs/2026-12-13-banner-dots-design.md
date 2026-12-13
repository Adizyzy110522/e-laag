# Events banner: vertical page dots — short design

Date: 2026-12-13. Status: approved by the owner ("go with (a), build it").

## Why
The banner moves between events vertically, so its position dots should be vertical too, with an
iOS-like springy feel.

## What the owner decided
- **Placement:** vertical dots on the **right edge, centred** on the card (option a).
- **Three or more events:** exactly **3 dots** show, a window onto the list. The middle dot is the
  current event, solid. The dots above and below are smaller and faint, fading out from the
  middle.
- **On a switch:** the column scrolls. The faint dot below slides up into the middle and becomes
  the solid one, while a new faint dot rises in at the bottom. Going back mirrors this.
- **Motion:** an "Apple bounce": a spring that overshoots slightly and settles.

## My calls
- **Two events:** 2 dots (a 3-dot window would suggest a third event). The solid dot switches
  between them with the same spring.
- **One event:** no dots, as now.
- **During a drag:** the dots follow the finger halfway. When the card moves on, they spring the
  rest of the way, so the bounce shows on release as well as on automatic switches.
- **Automatic switch:** the spring starts when the next event starts sliding in, not after it
  lands.
- **Spring:** RN `Animated.spring` on the native driver: stiffness 180, damping 16, mass 1, about
  0.6 of critical damping, so it gives one soft overshoot.
- **Sizes:** dots 6 px, 14 px apart. The faint ones are at 0.67 scale and 0.45 opacity. Those
  leaving or arriving fade to 0 one step further out.

## Approaches
1. **A column of 5 slots, all moved by one shared animated offset; each dot's size and fade are
   worked out from its distance to the middle** (chosen). When the event changes, the offset jumps
   by one step so nothing visibly moves, then springs to 0. It's all native-driver interpolation.
2. A dot per event, with the whole column scrolled. This was rejected: long lists need clipping,
   and wrapping from the last event to the first would scroll the whole list.

## Build
- New `src/components/home/EventDots.tsx`: `EventDots({ count, active, via, drag, height })`.
- `EventsCard` replaces its row of dots with it. Tests go in
  `src/components/home/__tests__/EventDots.test.tsx`.
