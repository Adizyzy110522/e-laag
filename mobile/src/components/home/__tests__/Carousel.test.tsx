import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Animated } from "react-native";
import { fakeTiming, useFakeTiming } from "../../../../test/fakeTiming";
import { places } from "../../../data/mock";
import { CAROUSEL, Carousel, cardXs, carouselItems, hiddenForEntry, hiddenForExit, revealAfterMs, type CarouselItem } from "../Carousel";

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

const items: CarouselItem[] = [
  { placeId: "a-1", image: "https://x/1" },
  { placeId: "a-2", image: "https://x/2" },
  { placeId: "a-3", image: "https://x/3" },
];

/** Records every Animated.timing config, and whether a loop was started. */
function captureTimings() {
  const configs: Animated.TimingAnimationConfig[] = [];
  jest.spyOn(Animated, "timing").mockImplementation((v, cfg) => {
    configs.push(cfg);
    return fakeTiming(v, cfg);
  });
  const loop = jest.spyOn(Animated, "loop");
  return { configs, loop };
}

test("one item per place, first photo, shuffled deterministically", () => {
  const a = carouselItems(places, () => 0);
  expect(a).toHaveLength(places.length);
  for (const it of a) expect(it.image).toBe(places.find((p) => p.id === it.placeId)!.images[0]);
  expect(a.map((i) => i.placeId)).not.toEqual(places.map((p) => p.id));
  expect(carouselItems(places, () => 0)).toEqual(a);
});

test("skips places without photos", () => {
  const some = [{ ...places[0], images: [] }, places[1]];
  expect(carouselItems(some, () => 0).map((i) => i.placeId)).toEqual([places[1].id]);
});

test("repeats the strip (at least twice) for the endless loop", async () => {
  await render(<Carousel items={items} visible onPick={() => {}} />);
  const n = screen.getAllByTestId("carousel-card").length;
  expect(n).toBeGreaterThanOrEqual(6);
  expect(n % items.length).toBe(0);
});

test("tapping a card picks its place", async () => {
  const onPick = jest.fn();
  await render(<Carousel items={items} visible onPick={onPick} />);
  await advance(0);
  await fireEvent.press(screen.getAllByLabelText("a-1")[0]);
  expect(onPick).toHaveBeenCalledWith("a-1");
});

test("entry: fast in from the left, braking (ease-out), then drift", async () => {
  const { configs, loop } = captureTimings();
  const { rerender } = await render(<Carousel items={items} visible={false} onPick={() => {}} />);
  await rerender(<Carousel items={items} visible onPick={() => {}} />);
  await advance(50); // the entry starts a couple of frames after the reposition
  const entry = configs.find((c) => c.duration === 1400)!;
  expect(entry).toBeDefined();
  expect(entry.easing!(0.2)).toBeGreaterThan(0.4);
  expect(loop).toHaveBeenCalled();
  const drift = configs.find((c) => c.easing && c.easing(0.5) === 0.5 && c.duration !== 1400);
  expect(drift).toBeDefined();
});

test("exit: slow to fast (ease-in)", async () => {
  const { configs } = captureTimings();
  const { rerender } = await render(<Carousel items={items} visible onPick={() => {}} />);
  await advance(2000);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} />);
  await advance(0);
  const exit = configs.find((c) => c.duration === 700)!;
  expect(exit).toBeDefined();
  expect(exit.easing!(0.2)).toBeLessThan(0.1);
});

test("not tappable while hidden or exiting", async () => {
  await render(<Carousel items={items} visible={false} onPick={() => {}} />);
  expect(screen.getByTestId("home-carousel").props.pointerEvents).toBe("none");
});

test("reduced motion: no drift, just a fade", async () => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  const { configs, loop } = captureTimings();
  const { rerender } = await render(<Carousel items={items} visible={false} onPick={() => {}} />);
  await rerender(<Carousel items={items} visible onPick={() => {}} />);
  await advance(0);
  expect(loop).not.toHaveBeenCalled();
  expect(configs.some((c) => c.duration === 1400)).toBe(false);
});

test("re-entering mid-exit turns around instead of jumping back to the left", async () => {
  const { rerender } = await render(<Carousel items={items} visible onPick={() => {}} />);
  await advance(2000);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} />);
  await advance(300); // exit still running
  await rerender(<Carousel items={items} visible onPick={() => {}} />);
  await advance(0);
  expect(stripTranslate()).toBeGreaterThan(-W);
});

test("the drift stops once the row has left, and restarts when it comes back", async () => {
  const stops: jest.Mock[] = [];
  const realLoop = Animated.loop;
  const loop = jest.spyOn(Animated, "loop").mockImplementation((a, cfg) => {
    const l = realLoop(a, cfg);
    const stop = jest.fn(l.stop.bind(l));
    stops.push(stop);
    return { ...l, start: l.start.bind(l), stop };
  });
  const { rerender } = await render(<Carousel items={items} visible onPick={() => {}} />);
  await advance(2000);
  expect(loop).toHaveBeenCalledTimes(1);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} />);
  await advance(800);
  expect(stops[0]).toHaveBeenCalled();
  await rerender(<Carousel items={items} visible onPick={() => {}} />);
  await advance(50); // the entry starts a couple of frames after the reposition
  expect(loop).toHaveBeenCalledTimes(2);
});

test("coming back after leaving, the drift restarts from the beginning (full speed, never a crawl)", async () => {
  // a linear 'drift' timing records the value it actually starts from
  const starts: number[] = [];
  let driftValue: Animated.Value | null = null;
  jest.spyOn(Animated, "timing").mockImplementation((v, cfg) => {
    const a = fakeTiming(v, cfg);
    if (!(cfg.easing && cfg.easing(0.5) === 0.5)) return a;
    driftValue = v as Animated.Value;
    return { ...a, start: (cb) => (starts.push((v as any).__getValue()), a.start(cb)) } as Animated.CompositeAnimation;
  });
  const { rerender } = await render(<Carousel items={items} visible onPick={() => {}} />);
  await advance(2000);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} />);
  await advance(800); // fully gone: the drift stops
  await act(async () => driftValue!.setValue(390)); // it had stopped near the end of the strip (S = 396)
  await rerender(<Carousel items={items} visible onPick={() => {}} />);
  await advance(0);
  expect(starts.at(-1)).toBe(0);
});

// ---- whole-card cutoff ----
const W = require("react-native").Dimensions.get("window").width;
const { cardW, gap } = CAROUSEL;
const step = cardW + gap;
const stripTranslate = () => {
  const strip = screen.getByTestId("carousel-strip");
  const s = require("react-native").StyleSheet.flatten(strip.props.style);
  return (s.transform as { translateX: number }[])[0].translateX;
};
const hiddenCards = () =>
  screen.getAllByTestId("carousel-card").filter((c) => require("react-native").StyleSheet.flatten(c.props.style)?.opacity === 0);

test("cardXs: each card's screen x from the drift and the slide", () => {
  // 3 cards, one copy = 3 steps; drift 10 → the strip starts at 10 − S
  const S = 3 * step;
  expect(cardXs(3, S, 10, 0)).toEqual([10 - S, 10 - S + step, 10 - S + 2 * step]);
  expect(cardXs(3, S, S + 10, 50)[0]).toBe(10 - S + 50); // drift wraps
});

test("entry hides every card not fully off the left edge, so cards only slide in whole", () => {
  expect(hiddenForEntry([-500, -cardW, -cardW + 1, 0, 300], cardW)).toEqual(new Set([2, 3, 4]));
});

test("exit hides the cards waiting off the left edge, so nothing trails in behind", () => {
  expect(hiddenForExit([-500, -cardW, -cardW + 1, 0, 300], cardW)).toEqual(new Set([0, 1]));
});

test("hidden cards come back once they're safely off-screen", () => {
  // off the left already → now; on screen at x=100 → once past the right edge
  expect(revealAfterMs(new Set([0]), [-300, 50], W, 36)).toBe(0);
  expect(revealAfterMs(new Set([0, 1]), [-300, 100], W, 36)).toBeCloseTo(((W - 100) / 36) * 1000);
  expect(revealAfterMs(new Set(), [100], W, 36)).toBe(0);
});

test("before it's ever shown, no card is on screen", async () => {
  await render(<Carousel items={items} visible={false} onPick={() => {}} />);
  const x0 = stripTranslate();
  const cards = screen.getAllByTestId("carousel-card");
  cards.forEach((c, i) => {
    const x = x0 + i * step;
    const hidden = require("react-native").StyleSheet.flatten(c.props.style)?.opacity === 0;
    expect(hidden || x + cardW <= 0 || x >= W).toBe(true);
  });
});

test("exit slides far enough that the leftmost visible card fully clears the right edge", async () => {
  const configs: Animated.TimingAnimationConfig[] = [];
  jest.spyOn(Animated, "timing").mockImplementation((v, cfg) => (configs.push(cfg), fakeTiming(v, cfg)));
  const { rerender } = await render(<Carousel items={items} visible onPick={() => {}} />);
  await advance(2000);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} />);
  await advance(0);
  expect(configs.find((c) => c.duration === 700)!.toValue).toBe(W + cardW);
});

test("at the exit, the cards off the left edge are hidden; after coming back they reappear", async () => {
  const { rerender } = await render(<Carousel items={items} visible onPick={() => {}} />);
  await advance(60_000); // entry done, hidden cards revealed
  expect(hiddenCards()).toHaveLength(0);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} />);
  await advance(0);
  expect(hiddenCards().length).toBeGreaterThan(0);
});

test("tells its parent when it has fully left (so the next thing can come in)", async () => {
  const onExited = jest.fn();
  const { rerender } = await render(<Carousel items={items} visible onPick={() => {}} onExited={onExited} />);
  await advance(2000);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} onExited={onExited} />);
  await advance(600);
  expect(onExited).not.toHaveBeenCalled();
  await advance(200);
  expect(onExited).toHaveBeenCalledTimes(1);
});

test("already gone when told to leave: reports it right away", async () => {
  const onExited = jest.fn();
  const { rerender } = await render(<Carousel items={items} visible={false} onPick={() => {}} onExited={onExited} />);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} onExited={onExited} />);
  await advance(0);
  expect(onExited).toHaveBeenCalled();
});

test("no blink on re-entry: the row stays blank until it's repositioned and the right cards are hidden", async () => {
  const rootOpacity = () => require("react-native").StyleSheet.flatten(screen.getByTestId("home-carousel").props.style).opacity;
  const { rerender } = await render(<Carousel items={items} visible onPick={() => {}} />);
  await advance(60_000);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} />);
  await advance(800); // fully gone
  await rerender(<Carousel items={items} visible onPick={() => {}} />);
  await act(async () => {}); // reposition happens; not a frame later yet
  expect(rootOpacity()).toBe(0);
  await advance(50); // next frame: shown again, entry running
  expect(rootOpacity()).toBe(1);
});
