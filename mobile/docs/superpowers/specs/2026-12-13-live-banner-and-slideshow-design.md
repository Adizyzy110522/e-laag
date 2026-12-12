# Live events banner and a shared zoom slideshow: design

Date: 2026-12-13. Approved by the owner in conversation ("yes, go ahead and build it … also apply the
same slideshow for the pages").

## Why

The owner wants Home's events banner to feel like a live city banner, and wants a photo slideshow
that feels alive instead of "static-looking" on the pages too.

## What changes

### 1. One slideshow everywhere (new `KenBurns` component in E-Laag)

- **Motion.** A photo slowly zooms in a little (scale 1 → 1.08) while it's shown. The next photo
  crossfades in on top, starting its own zoom from 1.
- **One photo.** It just zooms slowly once and stays.
- **Only when shown.** It runs only while `active`. When the photo list changes, it starts again from
  the cover.
- **Offline.** A photo that can't load falls back to the calm icon tile, like `PlacePhoto` today.
- **Motion rules.** Native-driver `Animated` only, with `motion.ease` for the fade. The zoom runs at a
  steady pace for the whole time the photo is shown.

### 2. Home events banner

- **Per event.** Each event plays its own `KenBurns`, changing photo every 3 s, starting from its
  cover.
- **Next event.** After 6 s, the next event **slides up** into view: the old event moves up and out
  while the new one rises from below. It replaces today's crossfade between events.
- **Swiping.** The sideways swipe stays, so the owner can skip by hand. A swipe restarts the 6 s
  wait.
- **Only the shown event animates.** Only the event in view, plus the one arriving during a slide,
  runs a slideshow.
- **Kept as it is:** the banner's entry and exit choreography with the carousel, the dots, tap to
  open, and the heading.

### 3. All Events page

No change: it shows the cover only, for performance.

### 4. Event page header

- **Slideshow.** It uses `KenBurns`, replacing the plain 5 s crossfade.
- **Limited scroll.**
  - The header starts at 46% of the screen height.
  - As the page scrolls, it moves up only until 34% of it is left, the same height as the Place
    page's cover.
  - Then it stays pinned while the sections scroll underneath.
  - Scrolling back to the top shows it all again.
- **Title.** It moves to the bottom left over the fade, like the Place page, with "TOWN · dates" and
  the "ended" tag under it.
- **Back button.** It stays fixed as now.

### 5. Place page cover

The fixed cover uses `KenBurns`, replacing its plain 5 s crossfade. Its layout is unchanged.

## Constraints

- **House style.** CLAUDE.md applies: theme tokens, native-driver motion, friendly comments, and tests
  in `src/__tests__` or component `__tests__`.
- **Home choreography.** It is tuned with the owner: only the banner's *between-events* change (fade
  becomes slide-up) and its photos change.
- **Zero cost.** No new dependencies.

## Approaches considered

- **Chosen:** a two-layer `KenBurns` component, with the current photo and the incoming photo each
  having their own zoom value.
- **Rejected:** expo-image's built-in `transition` crossfade. It can't pair a per-photo zoom with the
  fade, which is why the old slideshow looked static.

## Left to the builder

- Exact durations of the slide-up (around 700 ms) and the crossfade (around 900 ms).
- The test seams.
