# Dev: "On E-Laag now" card on the Events page

Owner-approved 2026-12-14.

**Why:** the owner wants to see, from Dev, exactly which events E-Laag's Home banner is showing.

## What it is

- A compact card at the top right of the Events page, beside the "Events" title.
- A small Carmine label **ON E-LAAG NOW** and a count of the events on the banner.
- Under it, one event at a time: its **title** (one line) and its **town**. No photo, no dates.
- Every 7 s (the banner's own pace) the next event drops in from above and settles with a small
  bounce, while the current one slides away downward. The order is the banner's order. One event:
  no rotation.
- Tapping the card opens that event's editor.
- Nothing on the banner: the card stays and says "Nothing on the banner" (quieter).
- It pauses while the owner is dragging the list, and carries on after.

## Same rule as E-Laag

E-Laag's banner rule (`homeEvents`: today's events, then upcoming by start, then ended ones Dev kept;
hidden ones left out; last night's activity still running counts as on) moves from
`mobile/src/data/events.ts` to `shared/eventTime.ts`, with the helpers it needs (`dateKey`,
`isActivityNow`, `eventHasEnded`). Mobile re-exports them, so E-Laag's behaviour and imports don't
change. Dev reads the same rule, so the card can't disagree with the phone.

## Approaches

- **Shared rule (chosen):** one source of truth.
- Copy the rule into Dev: quicker, but the two would drift apart.
