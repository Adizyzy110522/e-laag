import { fakeTiming, useFakeTiming } from "../../../../test/fakeTiming";
import { act, renderHook } from "@testing-library/react-native";
import { AccessibilityInfo, Animated } from "react-native";
import { useIntro } from "../useIntro";

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  useFakeTiming();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

test("runs wipeUp → filled → scan → hud → done (map already ready)", async () => {
  const { result } = await renderHook(() => useIntro(true, true));
  await advance(0);
  expect(result.current.phase).toBe("wipeUp");
  expect(result.current.neonOn).toBe(true);
  await advance(900);
  expect(result.current.phase).toBe("scan");
  await advance(1200);
  expect(result.current.phase).toBe("hud");
  expect(result.current.neonOn).toBe(false);
  await advance(700);
  expect(result.current.phase).toBe("done");
});

test("holds at filled until the map is ready", async () => {
  const { result, rerender } = await renderHook(({ ready }: { ready: boolean }) => useIntro(true, ready), {
    initialProps: { ready: false },
  });
  await advance(900);
  expect(result.current.phase).toBe("filled");
  await advance(500);
  expect(result.current.phase).toBe("filled");
  await rerender({ ready: true });
  await advance(0);
  expect(result.current.phase).toBe("scan");
});

test("...but never past 1.5 s after opening", async () => {
  const { result } = await renderHook(() => useIntro(true, false));
  await advance(1400);
  expect(result.current.phase).toBe("filled");
  await advance(100);
  expect(result.current.phase).toBe("scan");
});

test("wipe and scan ease in and out (no linear start or stop)", async () => {
  const configs: { easing?: (t: number) => number; duration?: number }[] = [];
  const realTiming = fakeTiming;
  jest.spyOn(Animated, "timing").mockImplementation((v, cfg) => {
    configs.push(cfg);
    return realTiming(v, cfg);
  });
  await renderHook(() => useIntro(true, true));
  await advance(900);
  for (const ms of [900, 1200]) {
    const c = configs.find((x) => x.duration === ms)!;
    expect(c.easing!(0.1)).toBeLessThan(0.05);
    expect(c.easing!(0.9)).toBeGreaterThan(0.95);
  }
});

test("leaves the wipe up only once the wipe has actually finished (the real map can't unpark early)", async () => {
  const realTiming = fakeTiming;
  jest.spyOn(Animated, "timing").mockImplementation((v, cfg) => {
    const a = realTiming(v, cfg);
    if (cfg.duration !== 900) return a;
    // a stalled UI thread: the wipe's native clock hasn't run, so it never reports finished
    return { ...a, start: () => a.start() };
  });
  const { result } = await renderHook(() => useIntro(true, true));
  await advance(2000);
  expect(result.current.phase).toBe("wipeUp");
});

test("stop freezes the intro", async () => {
  const { result } = await renderHook(() => useIntro(true, true));
  await advance(500);
  expect(result.current.phase).toBe("wipeUp");
  await act(async () => result.current.stop());
  await advance(5000);
  expect(result.current.phase).toBe("wipeUp");
});

test("reduced motion skips the wipe and the scan", async () => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  const phases: string[] = [];
  const { result } = await renderHook(() => {
    const r = useIntro(true, true);
    phases.push(r.phase);
    return r;
  });
  await advance(0);
  expect(result.current.phase).toBe("hud");
  await advance(300);
  expect(result.current.phase).toBe("done");
  expect(phases.slice(1)).not.toContain("wipeUp");
  expect(phases).not.toContain("scan");
});

test("not visible stays idle", async () => {
  const timing = jest.spyOn(Animated, "timing");
  const { result } = await renderHook(() => useIntro(false));
  await advance(3000);
  expect(result.current.phase).toBe("wipeUp");
  expect(timing).not.toHaveBeenCalled();
});

test("unmount mid-intro stops the animation and clears pending timers", async () => {
  const stops: jest.Mock[] = [];
  const realTiming = fakeTiming;
  jest.spyOn(Animated, "timing").mockImplementation((v, cfg) => {
    const a = realTiming(v, cfg);
    const stop = jest.fn(a.stop.bind(a));
    stops.push(stop);
    return { ...a, start: a.start.bind(a), stop };
  });
  const { unmount } = await renderHook(() => useIntro(true, true));
  await advance(500); // mid wipe-up: wipe running, "filled" timer pending
  expect(stops).toHaveLength(1);
  const clear = jest.spyOn(globalThis, "clearTimeout");
  await unmount();
  expect(stops[0]).toHaveBeenCalled();
  expect(clear.mock.calls.length).toBeGreaterThanOrEqual(1);
});

test("reopening replays the intro", async () => {
  const { result, rerender } = await renderHook(({ v }: { v: boolean }) => useIntro(v, true), {
    initialProps: { v: true },
  });
  await advance(3000);
  expect(result.current.phase).toBe("done");
  await rerender({ v: false });
  expect(result.current.phase).toBe("wipeUp");
  await rerender({ v: true });
  await advance(0);
  expect(result.current.phase).toBe("wipeUp");
  await advance(900);
  expect(result.current.phase).toBe("scan");
});
