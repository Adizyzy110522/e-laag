# Dev "On E-Laag now" card: plan

**Spec:** `mobile/docs/superpowers/specs/2026-12-14-dev-banner-ticker-design.md`

1. **Shared rule.** Move `dateKey`, `isActivityNow`, `eventHasEnded`, `homeEvents` to
   `shared/eventTime.ts`; `mobile/src/data/events.ts` re-exports them. Test first in
   `shared/__tests__/eventTime.test.ts` (order today → upcoming → kept-ended; hidden left out; a
   last-night activity keeps an event on). Mobile's existing tests must stay green unchanged.
2. **Card.** `dev/src/components/BannerTicker.tsx`: `BannerTicker({ events, nameOf, paused })`,
   `BANNER_TICKER = { intervalMs: 7000, ... }`. testIDs `banner-ticker`, `banner-ticker-count`,
   `banner-ticker-title`, `banner-ticker-town`. Tests first in `dev/src/__tests__/BannerTicker.test.tsx`:
   shows the first banner event's title and town and the count; leaves hidden/ended-not-kept out;
   moves to the next after 7 s and wraps; stays put while paused; one event never rotates; empty
   says "Nothing on the banner"; tap opens `/event/<id>`.
3. **Events page.** `ScreenHeader` gets an optional `right` slot; Events passes the card, paused
   while the list is being dragged. Test in `EventsList.test.tsx`: the card shows on the page.

Finish: all four suites + typechecks, emulator check, review.
