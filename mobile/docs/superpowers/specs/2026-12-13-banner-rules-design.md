# Home banner rules: design

Approved by the owner on 2026-12-13.

## Why

The Home banner showed only one of two events. It shows only today's events when any are on, and
otherwise only events starting within 30 days. The owner wants:
- every live event on the banner;
- ended events to leave the banner on their own;
- Dev to decide the exceptions.

## What the banner holds

Order:
1. **Happening today:** running today. A last-night activity still running counts as on.
2. **Coming up:** not started yet, soonest first, with no day limit.
3. **Ended (kept):** last day before today, and Dev turned on "Keep after it ends". The most recently
   ended comes first.

Rules:
- An event that Dev set to **Hidden** never shows on the banner.
- With nothing left, the banner hides, as it does today.
- Ended label: `Ended · Dec 13` (the end day). The line below shows the dates (`Dec 12 – Dec 13`).

## Data

`Event` gets two optional booleans in `shared/events.ts`:
- `bannerHidden`: missing means false.
- `bannerKeep`: missing means false. It means "keep on the banner after it ends".

How they're handled:
- `validateEvent` accepts them only as booleans. Anything else is an error, and a missing one stays
  missing.
- They're stored inside the event's JSON, so there's no migration.
- The backend must be deployed so that it keeps them. The deploy needs the owner's OK first.
- Old app versions ignore them.

## Dev

The event editor gets a "Home banner" section under the dates, with two tap chips styled like
Badges' SHOWN/HIDDEN:
- **SHOWN / HIDDEN** sets `bannerHidden`.
- **KEEP AFTER IT ENDS** (on or off) sets `bannerKeep`.

Hint: "Leaves the banner the day after it ends, unless kept."

## E-Laag elsewhere

- **All Events and town pages:** they still leave ended events out, and the banner settings don't
  affect them.
- **One exception:** when the banner's tapped event is a kept ended event, All Events pins it first,
  labelled Ended.

## Approaches

- **Chosen:** two optional switches on the event. They need no migration and no new screen.
- **Rejected:**
  - A single three-way setting, which is harder to read.
  - A separate Dev banner screen. The order is automatic, so there's nothing to arrange by hand.

## Left to the builder

- Test seams.
- The exact chip wording, within the above.
