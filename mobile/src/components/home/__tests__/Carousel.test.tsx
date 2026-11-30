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
