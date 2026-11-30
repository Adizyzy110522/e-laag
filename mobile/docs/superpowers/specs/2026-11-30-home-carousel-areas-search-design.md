# Home: Carousel, Swipe-up Areas, Live Search Index — Design

Date: 2026-11-30
Status: Approved 2026-11-30
Size: medium (three features on the Home screen, `app/index.tsx`)

## Intent

Make Home feel alive and quicker to use:

- An endless carousel of place photos gives people something to browse before they know what to search.
  Each photo is a shortcut to its place.
- The areas menu becomes a swipe-up panel.
- Search answers while you type.

**Context:** an **E-Laag Dev Mode** (admin app) is planned after the consumer app. From it the owner will
add, edit and delete areas and places, and set their images, and changes reach every user. So everything
here must read from the place/area data and never hard-code content. The owner is collecting real photos;
sample images stand in until then.

## Today ([app/index.tsx](../../../app/index.tsx), 653 lines)

- **Launch intro:** the greeting fades in at mid-screen and glides to rest. The search border grows from
  the centre, then the icon and text appear, then the controls appear. On later visits, everything just
  fades in over 500 ms (the `introPlayed` module flag).
- **SHOW AREAS:** a text button that toggles the area cards (`open`). They rise in, and the greeting and bar
  lift (`liftV`).
- **Search:** rises only on Enter (`submit`). The greeting and bar glide to the top (`top` 0 → 1), the area
  cards close, and a 2-column results grid fades in (`res`). Back (arrow or hardware) closes it
  (`closeSearch`).
- **Leaving:** `leave(go)` plays the exit (`exit` 0 → 1), then navigates.

## What the owner asked for

1. **Areas panel opens by swiping up.** The bottom shows **"SHOW AREAS"** with a **simple minimal arrow
   above it that bobs**.
2. **Endless carousel** of place photos. Tapping a photo opens the place it belongs to.
   - **Entry** starts **after the search bar's own intro has settled**. It comes in **from the left moving
     right**: smooth and fast at first, then it **brakes smoothly** into a continuous carousel drift.
   - **Exit** is **slow to fast**, still smooth. It's triggered when **Show Areas opens** or **a search
     starts**.
3. **The search bar goes up as soon as a key is typed**, and a **search index** shows below it. The owner
   chose a light list of matches (option B).
4. **Sample images for now.**

## Behaviour (owner-approved playback; the details were Claude's proposals; updated after the builder check)

### Carousel
- One photo per place (the first in `place.images`), so 24 with the sample data.
- Shuffled once per app launch: a module-level order, so it doesn't reshuffle on every visit to Home.
- It moves rightward continuously and wraps endlessly.
- It's tap-only and can't be dragged, so it never fights the areas swipe. Tapping plays `leave()`, then
  `router.push('/place/<id>')`.
- **Placement:** in the space between the search bar and the SHOW AREAS handle, centred vertically in
  that gap.
- **Re-entry:** when the areas panel closes, or search returns to idle, the carousel plays its entry again.
  It also plays its entry when coming back to Home in idle, after the 500 ms fade-in. It doesn't play over a
  restored list or grid.
- **Leaving Home** (photo, list row, area card, gear, Report): the carousel fades and drifts with everything
  else on the shared `exit` value. It doesn't play its own slow-to-fast exit, so navigation stays as quick
  as today. *(Claude's call)*
- **Reduce motion:** no entry slide and no drift. The row fades in and stays still.
- **Visibility:** hidden and not tappable while it's off-screen (exited), in search mode, or with the
  areas panel open.

### Areas panel
- **Handle:** a small chevron (Feather `chevron-up`) above the label. While the panel is closed, the
  chevron bobs gently up and down in a continuous loop.
- **Opening:** swipe up on the bottom handle area, or tap it. The carousel exits, then the cards rise in
  and the bar lifts, as today.
- **Open state:** the chevron flips to point down, the label reads **CLOSE AREAS**, and it stops bobbing.
  Swipe down on the handle, tap it, or press the phone's back button to close.
- **The swipe is a gesture trigger:** once it passes a distance or speed threshold, the existing panel
  animation plays. The cards don't follow the finger. *(Claude's call: simpler, and matches today's
  animation.)*

### Search index
- **On the first character** (the text goes from empty to non-empty):
  - the carousel exits;
  - the areas panel closes if it's open;
  - the greeting and bar glide to the top (the same motion as today's results mode);
  - a list fades in below the bar.
- **List:** matching **areas** first, then **places**. A place row shows the name, with "type · area"
  underneath. Matching is case-insensitive on name, type and area name, as today's results.
  - Tapping an area plays `leave()` then opens `/area/<id>`.
  - Tapping a place plays `leave()` then opens `/place/<id>`.
- **Enter** switches to today's full results grid. Typing more while the grid shows keeps filtering it
  live, as today. *(Claude's call)*
- **Backspacing the text to empty** keeps the bar at the top and the keyboard open; the list just empties.
  *(Owner, after the builder check)*
- **Search states:** there are three: **idle** (bar at rest, carousel showing), **list** (bar at the top,
  index list), and **grid** (bar at the top, full results).
  - **Back from the grid** (arrow or hardware) returns to the **list** with the text kept. *(Owner)*
  - **Back from the list** (arrow or hardware), or **closing the keyboard while the text is empty**, returns
    to **idle**: the list fades, the bar glides back down, the text clears, and the carousel re-enters.
- **No matches:** a single quiet line, e.g. "No matches", in the list's place. *(Claude's call)*
- **Coming back from a page opened through search:** the list or grid that was showing is restored, with
  the keyboard down, and the carousel stays hidden. It enters only when Home returns to idle.
  *(Claude's call; extends today's grid restore to the list)*
- **Animations must be interruptible:** the search, list and carousel animations must turn around smoothly
  from their current value (stop and restart), not wait for a chained `.start()` callback. This keeps quick
  back-then-type sequences from feeling laggy. *(Claude's call)*

## Goals

- Smooth on a budget Android phone (the owner tests on an Infinix SMART 8), including while typing.
- All content comes from data (`areas`, `places`), ready for Dev Mode.
- No new dependencies.

## Non-goals

- Dev Mode itself, or choosing which photos are "featured" in the carousel (a future Dev Mode setting).
- Dragging the carousel by hand.
- Changes to the results grid, the area page or the place page.
- A web-specific version.

## Anti-goals

- The carousel stuttering while typing or while the keyboard animates.
- The areas swipe and carousel taps interfering with each other.
- The carousel showing over the search list or the results grid, or being tappable while hidden.
- Opening a page twice from fast double taps (`leave()` already guards this; keep it).

## Approaches

**Carousel motion**
- **A. Built-in `Animated`, native driver. (Chosen.)**
  - The photo strip is drawn twice side by side.
  - A linear looping value gives the endless drift.
  - A separate entry offset is added on top. It starts about a screen-width to the left, so the photos
    arrive from the left, and brakes to 0 with an ease-out, so its speed fades smoothly into the drift
    with no jerk at the hand-off.
  - The exit offset accelerates (ease-in) to the right, off-screen.
  - It all runs on the UI thread, so typing can't make it stutter.
- **B. Add Reanimated.** More control, but a new dependency with build setup that isn't needed here.
  Rejected.
- **C. Auto-scroll a list on a JS timer.** Stutters when the JS thread is busy, which works against the
  smoothness goal. Rejected.

**Swipe:** React Native's built-in `PanResponder` on the handle area. One vertical gesture doesn't need
`react-native-gesture-handler`.

**Code layout:** new focused files under `src/components/home/` for the carousel, the areas handle and the
search list, plus a pure `searchIndex()` function in `src/data/`, unit-tested. `app/index.tsx` keeps the
choreography and state and wires them together.

## Constraints

- Expo SDK 58, React Native 0.88. Read https://docs.expo.dev/versions/v58.0.0/ before any Expo API
  (`mobile/AGENTS.md`).
- Every animation must work with `useNativeDriver: true`. `Animated.modulo`, `add` and `interpolate` are
  supported.
- Keep the existing launch intro, the greeting rotation, `leave()`, the results grid and the
  back-button behaviour.

## Left to the builder

- Card size, gap, corner radius and drift speed. Suggested starting points: portrait cards about 120 × 160,
  a 12 px gap, drift around 30–40 px/s, entry about 1.4 s, exit about 0.7 s. Expose the timings in one
  constants object so they're easy to tune on the device.
- Bob amplitude and period (suggested 6 px, about 1.4 s), and the swipe thresholds.
- The empty-list copy.
