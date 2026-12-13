# Dev Inquiries: open as a message, archive, delete — design

Status: approved by the owner on 2026-12-13 ("go with archive replacing done, write it up").

## Why

Today, the Inquiries screen in E-laag: Dev puts every inquiry's whole message, sender, date, place
and a "Mark done" button inside one card on a long list. It reads like a log, not like mail. The
owner wants three things:

- **Read an inquiry as a proper message:** tap it, and it opens in a pop-up.
- **Put handled inquiries away:** archive them.
- **Remove the ones not worth keeping:** delete them.

## Goals

- **The list:** short rows the owner can scan.
- **The pop-up:** tapping a row opens the inquiry and shows it like a letter.
- **Archive replaces Done:**
  - Tabs: **Inbox · Archived**.
  - Archive moves an inquiry from Inbox to Archived. **Move to inbox** brings it back.
- **Delete:** removes an inquiry for good, on the backend too, after a confirmation.

## Non-goals

- **No read/unread tracking.** It would need a database change. The Inbox count on Home already says
  what's waiting.
- **No replying to the sender.** Inquiries carry no contact details.
- **No bulk select, archive-all or delete-all.**
- **No changes to E-Laag's Report screen.**

## Anti-goals

- **Nothing on the owner's live data changes shape.** No migration.
- **Delete never happens on one stray tap.**
- **A save that failed never looks like it worked.** The list puts the item back and says so, as
  Mark done does today.

## Approaches considered

- **A. Archive replaces Done (chosen).**
  - It reuses the existing `done` flag, so the database doesn't change.
  - It's one idea, the way email works: archived means handled.
- **B. Archive as a third state next to Done.**
  - Tabs would be Open · Done · Archived.
  - It needs a new column and a live migration.
  - It's only worth it if "handled" and "put away" meant different things. The owner said they
    don't.

## The design

### List (Inquiries screen)

- **Tabs:** `INBOX` and `ARCHIVED`, uppercase and tracked, styled like today's filter pills.
  - The Inbox pill shows its count when there is one, e.g. `INBOX 3`.
  - The `ALL` tab goes away.
- **Order:** newest first, as today.
- **Each row:**
  - topic (kind label) and date on the first line;
  - sender and the first line of the message on the second, cut to one line;
  - an "Overseer" accent when the inquiry came from Overseer, as today.
- **No buttons on the row:** the whole row is the tap target.
- **Empty tab:** "Nothing here."
- **Loading and errors:** as today.

```
 INBOX 3 · ARCHIVED
 ┌───────────────────────────────┐
 │ NEW PLACE            Dec 12   │
 │ Juan · There's a waterfall…   │
 └───────────────────────────────┘
```

### Message pop-up

The pop-up is a sheet that slides up over the list, with a dimmed backdrop. It closes when the
owner:

- taps the backdrop;
- presses Android back;
- swipes it down.

It scrolls when the message is long.

Contents, top to bottom:

- **Label:** `NEW PLACE · FROM E-LAAG` (or `FROM OVERSEER`).
- **Sender:** the name, large. An empty name shows "Someone".
- **Date and time:** full, e.g. "December 12, 2026, 4:05 PM".
- **About line:** shown when the inquiry is about a place, e.g. `About: Sample Resort 1 →`.
  - Tapping it closes the sheet and opens that place, as today's link does.
  - If the place no longer exists, the line isn't shown.
- **A divider, then the full message** in body type.
- **Two buttons at the bottom:**
  - `ARCHIVE`, or `MOVE TO INBOX` when the inquiry is already archived.
  - `DELETE`.

### Archive / move to inbox

- **On tap:** it acts at once, with no question, because it's undone from the other tab. The sheet
  closes and the item leaves the current tab.
- **If the save fails:** the item goes back where it was, with "Couldn't save that. Try again."

### Delete

- **Confirmation:** `Alert.alert("Delete this inquiry?", "This can't be undone.", [Cancel,
  Delete (destructive)])`, the same pattern as deleting a place.
- **On confirm:** the sheet closes and the item leaves the list.
- **If the backend refuses:** the item comes back, with "Couldn't delete that. Try again."
- **Already gone:** a 404 (deleted elsewhere already) counts as success.

### Home

The Inquiries tile's badge keeps counting not-done (Inbox) inquiries. That logic is unchanged.

### Backend

- **New route:** `DELETE /v1/inquiries/:id`.
  - Owner-only, like the other inquiry routes.
  - It deletes the row and returns `{ ok: true }`, or 404 when no row matched.
  - Only the `inquiries` row goes; the send-limit tables are untouched.
- **Existing routes:** `GET` and `PUT /v1/inquiries` stay as they are. "Archived" is `done: true`
  on the wire. The field isn't renamed, to keep existing Dev builds working.
- **No migration.** Deploying the Worker needs the owner's OK, as always.

### Dev data layer

- **`Api`:** gains `deleteInquiry(id: string): Promise<void>`.
- **Remote mode:** calls the new route. 404 counts as done.
- **Local mode (`localApi`):** removes the inquiry from its stored copy.

## Constraints (from CLAUDE.md)

- **Colours:** from `useTheme()`.
- **Type:** `type.*` presets. Labels and buttons uppercase and tracked.
- **Motion:** built-in `Animated` with `useNativeDriver: true` and `motion.ease`, for the sheet
  slide and the swipe-down. No Reanimated.
- **Tests:**
  - Jest tests live under `dev/src/__tests__/`, never under `dev/app/`.
  - Backend tests in `backend/test/`.
- **Free services only.** Nothing new is needed.

## Left to the builder

- Sheet height, corner radius and the swipe-down distance that closes it.
- Whether the sheet is its own component, e.g. `dev/src/components/InquirySheet.tsx`. Recommended.
- How the first line of the message is cut: `numberOfLines={1}` is fine.

## My calls (owner can overrule)

- **No unread dot:** the earlier sketch showed one, but it needs read tracking, which is a non-goal.
- **Archive asks nothing, delete asks first:** archive can be undone, delete can't.
- **An empty sender shows "Someone":** a blank looks broken.
