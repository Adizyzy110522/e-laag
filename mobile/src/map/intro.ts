// Timelines of the place map's opening scan and closing fade.

export const INTRO = {
  readyCapMs: 1500, // longest wait (from opening) for the real map before the scan down starts anyway
  wipeUpMs: 900, // red band rises from the bottom, the inverted map appears below it
  scanMs: 1200, // band glides back down, revealing the real map above it
  neonFadeMs: 800, // neon roads fade back to normal after the scan
  hudMs: 700, // HUD animates in
  reducedHudMs: 300, // reduce motion: no wipe or scan, the HUD just fades in
} as const;

export const OUTRO = {
  hudOutMs: 300, // HUD leaves
  fadeMs: 700, // map zooms in while fading to black
  zoomDelta: 0.8, // how far it zooms in
  revealMs: 400, // black fades away, revealing the details page
} as const;

export type IntroPhase = "wipeUp" | "filled" | "scan" | "hud" | "done";
export type OutroPhase = "idle" | "hudOut" | "fade" | "reveal";
