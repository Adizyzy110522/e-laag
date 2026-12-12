# Badges in E-laag: Dev — design

Approved by the owner on 2026-12-12.

## Intent

E-Laag's Home shows a row of municipal badges at the top left (see the Home redesign spec). Today
every badge is a placeholder: the town's initial in a Carmine circle. The owner wants to manage
the badges from E-laag: Dev, the same way places and events are managed, so the change reaches
every phone:

- **Logo per town**: pick one from the gallery, replace it, or remove it (back to the initial).
- **Show or hide** a town's badge.
- **Order** of the badges.

## Approaches

1. **One whole-list save (chosen).** Dev edits every town's badge on one screen and sends the
   complete list in one request. Small data (one row per town), so there's no point in per-town
   routes; the backend replaces the list in one batch and bumps the version once.
2. Per-town routes (`PUT /v1/badges/:areaId`). More requests, and reordering touches every row
   anyway. Rejected.
3. Badges stored inside the places data. Mixes two things; rejected.

## Decisions

- **Logos are PNG**, not JPEG (owner's call), so a transparent background stays transparent. Dev
  crops the pick to a square in the gallery picker and shrinks it to 512 × 512 PNG before upload.
  The photo upload route accepts PNG as well as JPEG (checked by the file's signature) and serves
  each with its own content type. Keys end in `.png` or `.jpg`.
- **Default**: a town with no saved badge shows, with its placeholder, in the usual town order
  (`AREAS`). Nothing changes on E-Laag until the owner saves.
- **Storage**: D1 table `badges (area_id PRIMARY KEY, logo, shown, sort)`. The backend always
  answers with the *resolved* list: every town in `AREAS`, saved ones in their saved order, any
  town without a row appended after them, shown.
- **Routes**: `GET /v1/badges` → `{ version, badges }` (anyone). `PUT /v1/badges` with
  `{ badges }` (owner only): every town exactly once, `shown` a boolean, `logo` optional and an
  `https://` address. Replaces the list, bumps the version, deletes logos from storage that the
  new list no longer uses. `GET /v1/content` gains `badges`.
- **Shared** `shared/badges.ts`: the `Badge` type, `validateBadges`, `resolveBadges`.
- **Dev**: a "Badges" card on Home opens `/badges`: one row per town with its logo circle
  (tap to choose or replace; a Remove link when it has one), name, a SHOWN / HIDDEN toggle and
  ↑ / ↓ arrows (no drag library). A Save button, off until something changes; logos upload
  first ("Uploading logo 1 of 2…"). Back with unsaved changes asks "Discard changes?". Local mode
  keeps badges on the phone like everything else.
- **E-Laag**: content carries `badges`. Home's badge row follows the saved order, leaves hidden
  towns out, and shows logos. A town E-Laag knows that the list doesn't mention stays at the end.
  A saved copy from before badges counts as "no badges saved" (all placeholders). If every town
  is hidden, the row isn't drawn. "Download for offline" saves logos too, and the built-in
  snapshot gains `bundled-badges.json`.

## Non-goals

Adding or renaming towns (the town list stays fixed in `shared/places.ts`); tapping a badge;
badge sizes or styles per town.

## Left to the builder

Row styling within the theme tokens; exact copy of error messages.
