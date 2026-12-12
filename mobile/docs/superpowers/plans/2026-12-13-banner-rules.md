# Home banner rules: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:**
- The banner shows today's events, then those coming up, then ended events that Dev chose to keep.
- Dev can hide an event from the banner, or keep it after it ends.

**Architecture:**
- Two optional booleans, `bannerHidden` and `bannerKeep`, are added to `Event`.
- They pass through the shared `validateEvent`, which all three apps use.
- E-Laag's `homeEvents` applies the new order.
- Dev's editor sets the booleans with chips.

**Spec:** `mobile/docs/superpowers/specs/2026-12-13-banner-rules-design.md`

## Global constraints

- **Commits:** none until the owner asks.
- **Backend deploy:** only after the owner's explicit OK.
- **Tests:** in each package's own `__tests__`.
  - shared and backend: `npm test`, which runs vitest;
  - mobile and dev: `npx jest`.
- **Types:** `npx tsc --noEmit` in mobile and in dev.
- **Old data:** events without the fields must stay valid and behave as "shown, not kept".

## Review focus

1. **An old event without the fields.** It is valid, and it shows while live. Test in Task 1.
2. **A field with the wrong type** (for example `"yes"`) from a bad request. It is rejected with an
   error on that field. Test in Task 1.
3. **An event that is hidden and also kept.** It never shows: hidden wins. Test in Task 2.
4. **An ended event whose last-night activity is still running.** It counts as Happening today, not
   Ended. This is covered by the existing `eventHasEnded`, and Task 2 adds a test.
5. **All Events reached from a kept ended event.** That event is pinned and labelled Ended. Test in
   Task 2.

---

### Task 1: Shared event fields (`shared/events.ts`)

- `Event` gets `bannerHidden?: boolean` and `bannerKeep?: boolean`.
- `validateEvent` handles each of them:
  - copies it to the output only when it is `true`;
  - drops it when it is `false` or missing;
  - fails on any other value, with the error "Must be on or off." under its own key.
- Tests go in `shared/__tests__/events.test.ts`:
  - each `true` flag survives;
  - `false` is omitted;
  - missing is omitted;
  - `"yes"` gives errors `{bannerHidden: …}`.

### Task 2: E-Laag rules (`mobile/src/data/events.ts`)

**`homeEvents(events, now)`**
- Rule: not `bannerHidden`, and either not ended or `bannerKeep`.
- Order: on now (input order), then coming up (by start), then kept ended (by end, latest first).
- `UPCOMING_DAYS` is removed.

**Labels**
- `cardLabel`: ended → `Ended · ${dayText(e.end)}`.
- `cardWhen`: ended → `rangeText(start, end)`.
- `areaEventLabel`: ended → `Ended · ${rangeText}`. This is used for the pinned card in All Events.

**`allEvents`**
- `first` may also be an ended event when it is kept and not hidden.
- The other lists don't change.

**Elsewhere**
- Home's comment at `app/index.tsx:103` is updated.

**Tests** (`mobile/src/data/__tests__/events.test.ts`):
- the order across all three groups;
- a far-future event is included;
- a hidden event is excluded;
- an ended event is excluded unless kept;
- an event that is hidden and kept is excluded;
- an event with a last-night activity still running counts as on;
- the labels;
- the pinned kept ended event in `allEvents`.

### Task 3: Dev editor (`dev/src/eventForm.ts`, `dev/app/event/[id].tsx`)

**Form**
- `EventForm` gets `bannerHidden: boolean` and `bannerKeep: boolean`, both false by default.
- `eventToForm` reads them.
- `formToInput` sets each flag only when it is true.

**Editor**
- A "Home banner" section goes after the dates.
- Chips:
  - `banner-shown`: "Shown" / "Hidden";
  - `banner-keep`: "Keep after it ends".
- Both are styled like Badges' chip.
- Hint: "Leaves the banner the day after it ends, unless kept."

**Tests**
- `eventForm.test.ts`: the form ↔ input round trip.
- `Editor` or event-editor test: tapping the chips toggles them, and save sends the flags.

### Task 4: Backend

- Run backend `npm test`. It should pass with no change, since the backend stores
  `validateEvent(...).event`.
- Add a test: POSTing or PUTting an event with `bannerKeep: true` stores it.
- **Deploy:** ask the owner first.

### Task 5: Emulator

- In Dev, set the event flags on a test event only.
- Check the E-Laag banner order and labels.
- Undo any test edits.
