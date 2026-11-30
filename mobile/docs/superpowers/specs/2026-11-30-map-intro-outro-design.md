# Map Intro & Outro — Design

Date: 2026-11-30
Status: Approved 2026-11-30
Size: small change (refines the place map modal's opening scan, adds a closing transition)

## Intent

Opening the map from a place's Location section should feel like a scan. The map is revealed out of the
details page rather than slid over it. Closing it should feel like stepping back into the details page,
not like a modal being dismissed.

Today ([PlaceMapModal.tsx](../../../src/components/PlaceMapModal.tsx), [IntroScan.tsx](../../../src/components/map/IntroScan.tsx),
[useIntro.ts](../../../src/components/map/useIntro.ts)), the modal **slides up and covers** the details page.
It then runs a single top-to-bottom sweep: a faint lead band draws an inverted map, and a carmine band
reveals the real map behind it. Tapping skips. Closing is the modal's default slide-down.

## Opening sequence (owner's spec)

1. **Wipe up.** A red gradient band rises from the bottom of the screen. Above the band, the details page
   stays visible. Below the band (everywhere it has passed), the **inverted map** shows.
2. **Filled.** The band leaves the top of the screen, and the whole screen is the inverted map.
3. **Scan down.** The band sweeps back down. Above it the **real map** appears, and below it the inverted
   map remains, like a scanner pass.
4. **HUD.** The HUD animates in, with the existing staggered entrance.

## Closing sequence (owner's spec)

Triggered by the map's back arrow, the hardware back button or the back gesture:

1. **HUD exits.** The staggered entrance plays in reverse.
2. **Zoom and fade.** The map zooms in smoothly (about +0.8 zoom) toward the current centre of the
   screen, wherever the user has panned to. At the same time it fades to **pure black**, in both light and
   dark mode.
3. **Details page fades in** from black, and the modal is gone.

## Decisions

- **No tap-to-skip.** The opening always plays in full. *(Owner)*
- **Going back mid-opening** stops the opening and starts the closing sequence from where it is. The HUD
  exit is skipped for any HUD parts that haven't appeared yet. *(Claude's call, accepted)*
- **Timings:** see the table below. *(Claude's call, accepted; to be tuned on the device)*
- **Reduce motion** (system setting): opening shows the map at once and fades the HUD in over 300 ms (as today;
  the real map is a SurfaceView, which cannot fade); closing fades the HUD out and fades to black and out with
  no zoom. *(Claude's call)*

| Step | Duration |
|---|---|
| Wipe up | ~900 ms |
| Scan down | ~1200 ms |
| HUD in | 700 ms (existing) |
| HUD out | ~300 ms |
| Zoom + fade to black | ~700 ms |
| Details fade in | ~400 ms |

## Approaches

The real map renders in a SurfaceView on Android. It can't be clipped, translated by a transform, or faded,
so it can't sit *partly* visible during the wipe up.

- **A. Park the real map off-screen during the wipe up. (Chosen.)** The real map loads while positioned
  off-screen via layout (`left`, not a transform, which SurfaceView honours). Once the inverted map fills
  the screen, it moves into place behind it, unseen. The scan down then reuses today's mechanism: the
  inverted map is clipped to the area below the band, over the real map. Map panning and zooming
  performance is unchanged.
- **B. Render the real map in a TextureView too.** This is simpler, because everything becomes clippable
  and fadeable. It was rejected because it makes panning and zooming heavier for the whole time the map is
  open, which is noticeable on budget phones (the owner tests on an Infinix SMART 8).

## How (for the builder)

- **Modal:** `animationType="none"`, `transparent`, no background colour, so the details page shows above
  the band during the wipe up. The status bar stays translucent.
- **Waiting for the maps to load:** the wipe up starts immediately on open. Until the inverted map has
  drawn, the area below the band is the inverted style's plain background colour; the map fades in when it
  draws (keep today's `onDidFinishRenderingMapFully` and cover-fade approach). At **Filled**, the scan down
  waits for the real map's style to load, capped at 1.5 s (today's `readyCapMs`).
- **Neon roads:** keep today's behaviour. Neon is on during the scan down and fades out when the HUD
  arrives.
- **Closing:** the HUD exit uses the existing `intro.hud` value run back to 0. Zoom with the camera ref's
  `zoomTo(currentZoom + 0.8, { duration })`, which keeps the centre. Read `currentZoom` from the map ref's
  `getZoom()`, falling back to a fixed delta if it fails. The fade is a black overlay view's opacity going
  0 → 1, laid over the map. At full black: unmount the maps, keep the black overlay, then fade the
  overlay's opacity 1 → 0, and call `onClose()` when it finishes, so the details page underneath fades in.
- **Back handling:** `onRequestClose` and the HUD back arrow both start the closing sequence instead of
  calling `onClose` directly. Ignore repeated back presses while it's running.
- **Web** (`PlaceMapModal.web.tsx`): out of scope; leave as is.

## Non-goals

- Changes to the HUD layout, map styles, or the routing and GPS features.
- A web version of the transitions.

## Anti-goals

- The details page flashing, jumping, or sliding at any point.
- The real map visibly popping in during the wipe up.
- Map interaction feeling slower after the intro.

## Testing

- Update `useIntro`, `IntroScan`, and `PlaceMapModal` unit tests for the new phases (`wipeUp → filled →
  scan → hud → done`, plus the closing phases) and for the removal of tap-to-skip.
- Check on the Infinix SMART 8 over USB: open and close several times, close mid-opening, close after
  panning away, light and dark mode, and reduce motion.
