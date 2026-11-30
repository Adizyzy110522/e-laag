# Place page refinements — design

**Size:** small change (four parts). **Status:** approved by the owner, 2026-12-01 ("pinned with the cover, go ahead").

## Why

The owner is polishing the Place page: amenity icons feel oversized, the cover photo disappears as
soon as you scroll, switching tabs needs a tap, and there's no way to report a wrong detail from the
place itself.

## What

1. **Smaller amenity icons:** 24 → 18 px, tiles a little tighter (vertical padding 14 → 10, gap 8 → 6).
   Same grid and labels.
2. **Fixed cover:** the photo, the place name and the IMAGES / DETAILS tabs form a fixed header; only
   the tab content below scrolls. The photo keeps its intro zoom and slideshow; the scroll-driven zoom
   goes (nothing scrolls over it any more). The header is the current photo band (spacer + fade band,
   ~34% of the screen) plus the tab row.
3. **Swipe between tabs:** a sideways flick on the content switches tabs (left → Details, right →
   Images), with the same indicator animation and content reveal as tapping. Vertical scrolling is
   unaffected: a move only counts as a swipe when it's clearly sideways.
4. **Report changes:** a round icon button in the top right of the cover (same style as the back
   button, flag icon, label "Report changes to this place") opens the existing Report screen with
   **Place update** preselected and "About: <place name>" shown under the type picker. The report
   sent includes the place's id.

## Approaches considered

- Tabs **pinned with the cover** (picked) vs scrolling with the content (≈6% more scroll room, but
  you must scroll up to switch).
- Swipe as a **flick that switches tabs** (picked) vs a pager whose content follows the finger: the
  two tabs differ a lot in height, so a pager would leave a large blank area under Images.

## How (decided)

- Swipe decision is a pure function `swipeTab(current, dx, vx)` → the tab to show: switch when
  `|dx| ≥ 60` or `|vx| ≥ 0.4` in the right direction, otherwise stay. Claimed by a `PanResponder`
  only when `|dx| > 16` and `|dx| > 1.5 × |dy|`.
- Report route params: `/report?type=place_update&placeId=<id>`. Report screen starts on `type` when
  it's a valid report type; with a known `placeId` it shows the place name and adds `placeId` to the
  report. `Report` type gains optional `placeId`.

## Non-goals

- No change to the bento grid, gallery, map, or Report screen layout beyond the "About" line.

## Left to the builder

- Exact header measurements and spacing; tests in `src/` (amenity icon size, header outside the
  scroll area, swipe switches tabs both ways and ignores small/vertical moves, report button
  navigation, Report screen preset + placeId sent).
