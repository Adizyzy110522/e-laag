# All events page and a wider Home banner — short design

Approved by the owner on 2026-12-12, after the events walkthrough.

## Why

The Home banner opened only the event it happened to be showing. People also want to browse
everything that's on or coming, so the banner now opens a list of every event. The banner
should also feel like part of Home: edge to edge like the carousel, and a bit bigger.

## What

**All events page** (`/events`, opened only from the Home banner):

- Tapping the banner plays Home's exit, then opens `/events?first=<id>`, where `<id>` is the
  event the banner was showing (or arriving at, mid-swipe).
- From the top: back arrow and "All events", then a search box. Then the pinned event's card
  with no heading. Then **On now** (running events), then **Coming up** (by start date).
- The pinned event isn't repeated. Ended events are left out. There's no 30-day limit. An empty
  group hides its heading.
- The cards are the wide event cards from the area pages, labelled with the town first:
  "Bato · Coming up · Jan 5 – Jan 14". Tapping a card fades the page out and opens the event.
- Search matches the title or the town name, and filters the pinned card too.
- A pinned event that has gone or ended is skipped. With nothing to list, the page says "No
  events right now."
- Motion matches the area page: staggered fade-up in, fade-out before navigating, replayed on
  return.

**Banner**: the owner first asked for edge to edge with side masks, saw it, and went back to
an inset card. It now sits 20 in from each side (was 32), with corners of 6 (was 12, now the
same as the carousel's cards). The height grows from 132 to 160, still capped by the space
above the greeting.

## Not in scope

- Other ways into the list (Settings, a tab).
- A list of ended events.
- Filtering by town (the area pages already do that).

## Approaches

- Grouped list with the event pinned on top (chosen).
- Everything, with ended events last (rejected: the list grows every year).
- One flat list (rejected: harder to scan).
