# Home: events card — design

Date: 2026-12-11. Size: a small change (short design).

## Intent

Home should show what's happening **today**. For example, a fiesta that runs for two weeks in
Bato shows up every day of those two weeks. When several events overlap, a single card slides
through them, like a sale banner.

## What the owner decided

- **Place:** at the top of Home, above the greeting and search bar, in the empty space under the
  Report and Settings icons. The greeting stays where it is, just above the bar.
- **Form:** **one fixed card**. The card itself doesn't move or scroll. Only its contents change,
  one event after another. There's no sideways swipe strip.

## Approaches considered

1. Sideways swipe strip with dots, like most sale banners. **Not chosen:** the owner wants a card
   that stays still.
2. **A fixed card whose contents fade from one event to the next.** **Chosen.**
3. A strip of small peeking cards, like the carousel. **Not chosen:** two moving photo strips on
   one screen would compete.

## Design

- **Data (owned by Dev Mode later):** a new `Event` type and sample events in `src/data/`. Nothing
  about events is hard-coded in the screen.
  - Fields: `id`, `title`, `image`, `start` and `end` (calendar dates, inclusive), `areaId`, and
    an optional `placeId`.
  - *Claude's call:* the sample dates are set relative to the current day, so there is always
    something to see during development. Some sample events are on today, one is past and one is
    in the future.
- **Which events show:** a pure helper `eventsToday(events, now)` returns the events with
  `start ≤ today ≤ end`, using the phone's local date. It has unit tests, including the first and
  last day.
- **The card:**
  - full width inside Home's side padding;
  - the event photo fills it, with a dark gradient so the text reads;
  - a small uppercase tracked label (e.g. `HAPPENING TODAY`);
  - the event title;
  - a line with the area and end date (e.g. `Bato · Until Jan 20`).
  - Colours come from `useTheme()`, and type from `type.*` and `fonts.*`.
- **Slideshow:**
  - With 2 or more events, the contents crossfade to the next event every ~5 s, using `Animated`
    with the native driver, and loop.
  - Small dots show which event is showing.
  - With 1 event there's no timer and no dots. With 0 events there's **no card**, and Home looks
    exactly as it does today.
  - The timer stops while Home isn't showing.
- **Tap:** opens the event's place if it has a `placeId`, otherwise its area page. It goes through
  Home's usual `leave(go)` exit animation.
- **Fitting the tuned motion (Claude's call, the owner can change it):**
  - **Launch:** the card fades in after the carousel has entered, so the tuned intro keeps its
    order.
  - **Coming back to Home:** it fades in with everything else.
  - **Show Areas and typing:** the bar lifts into the card's space. So the card fades out quickly
    as that step starts, and comes back when the bar has settled and the carousel returns.
  - All existing Home steps stay as they are.

## Non-goals

- No event detail page.
- No event list.
- No date picker or calendar.
- No backend.

## Left to the builder

- The exact card height and spacing. It has to fit between the icon row and the greeting.
  - On very short screens, it may shrink or hide rather than overlap.
- The component goes in `src/components/home/EventsCard.tsx`, with tests in
  `src/components/home/__tests__/` and Home tests in `src/__tests__/`.
- Timings are measured with `test/fakeTiming.ts`.
