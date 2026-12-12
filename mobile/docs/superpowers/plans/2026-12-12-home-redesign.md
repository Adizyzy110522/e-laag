# Home redesign and badges — implementation plan

**Spec:** `mobile/docs/superpowers/specs/2026-12-12-home-redesign-design.md`
**Execution:** inline, TDD. Commit only when the owner asks.

## Task 1: badges

- Add `Area.logo?: string` in `src/data/mock.ts`.
- Add the component `src/components/home/Badges.tsx`, exporting `BADGES = { size: 28, gap: 8, stackFrom: 5, overlap: 10 }`.
- Tests (`src/components/home/__tests__/Badges.test.tsx`):
  - 3 badges sit in a row with gaps;
  - 5 badges overlap;
  - a logo shows the image, and no logo shows the initial;
  - not pressable;
  - the screen-reader label.

## Task 2: the banner fades down in and up out

- In `EventsCard`, the translateY output becomes `[-EVENTS.rise, 0]`.
- Update the two motion tests in `EventsCard.test.tsx`.

## Task 3: Home layout

- Positions:
  - `greetTop = insets.top + 64`;
  - search under it;
  - `carouselTop = handleTop - 24 - CAROUSEL.cardH`;
  - the banner centred between the bar's bottom and `carouselTop`.
- Show Areas: drop the lift (`liftV`). The area cards start 24 below the bar.
- The badges go top left, with opacity `ctlOpacity × idleOnly`, and are hidden while searching.
- Tests (`src/__tests__/Home.test.tsx`):
  - the order is search < banner < carousel < handle;
  - opening Areas doesn't move the search bar;
  - the area cards sit below the bar;
  - one badge per area, hidden while searching.

## Task 4: verify

- Run jest and tsc.
- On the emulator: the intro, Show Areas open and close, typing and back.
- Update CLAUDE.md's Home choreography notes.
