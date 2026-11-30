import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Animated } from "react-native";
import { fakeTiming, useFakeTiming } from "../../../../test/fakeTiming";
import { places } from "../../../data/mock";
import { Carousel, carouselItems, type CarouselItem } from "../Carousel";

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
  await advance(0);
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

const windowX = () => {
  const s = require("react-native").StyleSheet.flatten(screen.getByTestId("carousel-window").props.style);
  return (s.transform as { translateX: number }[])[0].translateX;
};
const W = require("react-native").Dimensions.get("window").width;

test("before it's ever shown, the whole row is off-screen to the left", async () => {
  await render(<Carousel items={items} visible={false} onPick={() => {}} />);
  expect(windowX()).toBe(-W);
});

test("after the exit, the whole row is off-screen to the right", async () => {
  const { rerender } = await render(<Carousel items={items} visible onPick={() => {}} />);
  await advance(2000);
  expect(windowX()).toBe(0);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} />);
  await advance(800);
  expect(windowX()).toBe(W);
});

test("re-entering mid-exit turns around instead of jumping back to the left", async () => {
  const { rerender } = await render(<Carousel items={items} visible onPick={() => {}} />);
  await advance(2000);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} />);
  await advance(300); // exit still running
  await rerender(<Carousel items={items} visible onPick={() => {}} />);
  await advance(0);
  expect(windowX()).not.toBe(-W);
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
  await advance(0);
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
