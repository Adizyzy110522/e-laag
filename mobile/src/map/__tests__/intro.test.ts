import { INTRO, OUTRO } from "../intro";

test("intro timeline: wipe up, scan down, HUD — waits up to 1.5 s for the map", () => {
  expect(INTRO).toEqual({
    readyCapMs: 1500,
    wipeUpMs: 900,
    scanMs: 1200,
    neonFadeMs: 800,
    hudMs: 700,
    reducedHudMs: 300,
  });
  expect(INTRO.wipeUpMs + INTRO.scanMs + INTRO.hudMs).toBeLessThanOrEqual(3000);
});

test("outro timeline: HUD out, zoom + fade to black, reveal", () => {
  expect(OUTRO).toEqual({ hudOutMs: 300, fadeMs: 700, zoomDelta: 0.8, revealMs: 400 });
});
