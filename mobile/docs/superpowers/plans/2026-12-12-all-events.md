# All events page and a wider banner — implementation plan

**Spec:** `mobile/docs/superpowers/specs/2026-12-12-all-events-design.md`
**Execution:** inline, TDD. Commit only when the owner asks.

## Task 1: the grouping helper

- In `src/data/events.ts`, add
  `allEvents(events: Event[], firstId: string | undefined, now: Date): { first: Event | null; onNow: Event[]; comingUp: Event[] }`.
- Ended events are dropped. `first` is the matching, not-ended event. It's removed from the groups.
  `onNow` keeps the given order; `comingUp` is sorted by start.
- Tests (`src/data/__tests__/events.test.ts`):
  - the pinned event comes out first and isn't repeated;
  - the groups and their order;
  - ended events are dropped;
  - a gone or ended pinned event gives `first = null`.

## Task 2: the All events screen

- Add the screen at `app/events.tsx`. It reuses `AreaEventCard`, with the label
  `${town} · ${areaEventLabel(e)}`. Search filters on the title or the town.
- Tests (`src/__tests__/AllEventsScreen.test.tsx`):
  - pinned first, then the On now and Coming up headings;
  - search filters by title and by town, including the pinned card;
  - an empty group hides its heading;
  - "No events right now." when there's nothing to list;
  - tapping a card pushes `/event/<id>` after the exit fade.

## Task 3: the banner

- The banner tap pushes `/events?first=<id>`.
- The `events-wrap` sits `EVENTS.sideInset` (20) from each side.
- `EVENTS.cardH` becomes 160, and the corners use `radius.sm` (6).
- No side masks: the owner tried full width with masks, then went back to an inset card.
- Tests:
  - Home: the banner tap goes to `/events?first=bato-fiesta`; the wrap is 20 from each side.
  - EventsCard: radius 6, no masks, and the height is 160.

## Task 4: verify

Run jest and tsc, then try it on the emulator: the banner, then the list, then an event, then Back.
