import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Animated, PanResponder, type PanResponderGestureState } from "react-native";
import { fakeTiming, useFakeTiming } from "../../../../test/fakeTiming";
import { places } from "../../../data/mock";
import { CAROUSEL, Carousel, DRAG, cardXs, carouselItems, dragClaims, hiddenForEntry, hiddenForExit, revealAfterMs, type CarouselItem } from "../Carousel";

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

test("no card pops in while the entry is still sliding: waiting cards stay hidden until it has landed", async () => {
  // On a 680 px screen, card 8 starts hidden and lands 20 px short of the right edge, so a reveal
  // timed as if the strip were already in place would fire ~0.56 s into the 1.4 s entry.
  jest.spyOn(require("react-native"), "useWindowDimensions").mockReturnValue({ width: 680, height: 1400, scale: 1, fontScale: 1 });
  await render(<Carousel items={items} visible onPick={() => {}} />);
  await advance(50); // repositioned, entry running
  expect(hiddenCards().length).toBeGreaterThan(0);
  await advance(950); // ~1 s in: still sliding
  expect(hiddenCards().length).toBeGreaterThan(0);
});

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

// ---- drag and fling ----
/** Stand-in for Animated.decay: settles 500 ms after start, moved by velocity × 300; stopping leaves it where it is. */
const decays: { cfg: Animated.DecayAnimationConfig; stop: jest.Mock }[] = [];
function useFakeDecay() {
  decays.length = 0;
  jest.spyOn(Animated, "decay").mockImplementation((value, cfg) => {
    const v = value as Animated.Value;
    let id: ReturnType<typeof setTimeout> | undefined;
    let done: Parameters<Animated.CompositeAnimation["start"]>[0];
    const stop = jest.fn(() => {
      if (id === undefined) return;
      clearTimeout(id);
      id = undefined;
      done?.({ finished: false });
    });
    decays.push({ cfg, stop });
    return {
      start(cb) {
        done = cb;
        id = setTimeout(() => {
          id = undefined;
          v.setValue((v as unknown as { __getValue(): number }).__getValue() + (cfg.velocity as number) * 300);
          done?.({ finished: true });
        }, 500);
      },
      stop,
      reset: stop,
      _isUsingNativeDriver: () => false,
    } as Animated.CompositeAnimation;
  });
}
type PanCfg = Parameters<typeof PanResponder.create>[0];
const gesture = (g: Partial<PanResponderGestureState>) => ({ dx: 0, dy: 0, vx: 0, vy: 0, ...g }) as PanResponderGestureState;
async function draggable(visible = true) {
  useFakeDecay();
  const create = jest.spyOn(PanResponder, "create");
  const r = await render(<Carousel items={items} visible={visible} onPick={() => {}} />);
  await advance(2000);
  return { ...r, pan: (): PanCfg => create.mock.calls.at(-1)![0] };
}
const grant = (pan: () => PanCfg) => act(async () => pan().onPanResponderGrant!({} as never, gesture({})));
const move = (pan: () => PanCfg, dx: number) => act(async () => pan().onPanResponderMove!({} as never, gesture({ dx })));
const release = (pan: () => PanCfg, dx: number, vx: number) =>
  act(async () => pan().onPanResponderRelease!({} as never, gesture({ dx, vx })));

test("dragClaims: past 8 px and mostly sideways", () => {
  expect(DRAG).toEqual({ claimPx: 8, deceleration: 0.997 });
  expect(dragClaims(10, 2)).toBe(true);
  expect(dragClaims(5, 0)).toBe(false);
  expect(dragClaims(10, 20)).toBe(false);
  expect(dragClaims(-12, 3)).toBe(true);
});

test("cardXs wraps long drags to the left", () => {
  const S = 3 * step;
  expect(cardXs(3, S, -10, 0)[0]).toBe(S - 10 - S);
});

test("drag moves the strip 1:1 with the finger", async () => {
  const { pan } = await draggable();
  const before = stripTranslate();
  await grant(pan);
  await move(pan, 50);
  expect(stripTranslate()).toBeCloseTo(before + 50);
});

test("touching pauses the drift", async () => {
  const stops: jest.Mock[] = [];
  const realLoop = Animated.loop;
  jest.spyOn(Animated, "loop").mockImplementation((a, cfg) => {
    const l = realLoop(a, cfg);
    const stop = jest.fn(l.stop.bind(l));
    stops.push(stop);
    return { ...l, start: l.start.bind(l), stop };
  });
  const { pan } = await draggable();
  await grant(pan);
  expect(stops[0]).toHaveBeenCalled();
});

test("release with speed glides with that speed, then the drift resumes", async () => {
  const { pan } = await draggable();
  const loop = jest.spyOn(Animated, "loop");
  await grant(pan);
  await move(pan, 40);
  await release(pan, 40, 1.2);
  expect(decays.at(-1)!.cfg).toMatchObject({ velocity: 1.2, deceleration: 0.997, useNativeDriver: true });
  await advance(400);
  expect(loop).not.toHaveBeenCalled();
  await advance(200);
  expect(loop).toHaveBeenCalledTimes(1);
});

test("slow release resumes the drift at once", async () => {
  const { pan } = await draggable();
  const loop = jest.spyOn(Animated, "loop");
  await grant(pan);
  await release(pan, 40, 0);
  await advance(0);
  expect(decays).toHaveLength(0);
  expect(loop).toHaveBeenCalledTimes(1);
});

test("after a fling the drift runs a full lap from 0 (no crawl)", async () => {
  const { pan } = await draggable();
  const starts: { from: number; duration?: number }[] = [];
  jest.spyOn(Animated, "timing").mockImplementation((v, cfg) => {
    const a = fakeTiming(v, cfg);
    if (!(cfg.easing && cfg.easing(0.5) === 0.5)) return a;
    return {
      ...a,
      start: (cb) => (starts.push({ from: (v as unknown as { __getValue(): number }).__getValue(), duration: cfg.duration }), a.start(cb)),
    } as Animated.CompositeAnimation;
  });
  await grant(pan);
  await release(pan, 40, 1);
  await advance(600);
  expect(starts.at(-1)).toEqual({ from: 0, duration: ((items.length * step) / CAROUSEL.speed) * 1000 });
});

test("grabbing mid-glide stops it where it is", async () => {
  const { pan } = await draggable();
  await grant(pan);
  await release(pan, 40, 1);
  await advance(200);
  const before = stripTranslate();
  await act(async () => screen.getByTestId("home-carousel").props.onTouchStart?.({}));
  await grant(pan);
  expect(decays.at(-1)!.stop).toHaveBeenCalled();
  expect(stripTranslate()).toBeCloseTo(before);
});

test("can't be dragged while hidden or leaving", async () => {
  const { pan, rerender } = await draggable(false);
  expect(pan().onMoveShouldSetPanResponder!({} as never, gesture({ dx: 30 }))).toBe(false);
  await rerender(<Carousel items={items} visible onPick={() => {}} />);
  await advance(2000);
  expect(pan().onMoveShouldSetPanResponder!({} as never, gesture({ dx: 30 }))).toBe(true);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} />);
  expect(pan().onMoveShouldSetPanResponder!({} as never, gesture({ dx: 30 }))).toBe(false);
});

test("an exit mid-glide stops the glide and hides by the current position", async () => {
  const { pan, rerender } = await draggable();
  await advance(60_000); // everything revealed
  await grant(pan);
  await move(pan, 2 * step);
  await release(pan, 2 * step, 1);
  await advance(200);
  await rerender(<Carousel items={items} visible={false} onPick={() => {}} />);
  await advance(0);
  expect(decays.at(-1)!.stop).toHaveBeenCalled();
  const cards = screen.getAllByTestId("carousel-card");
  // positions as the component sees them: the strip translate minus the exit slide (which jumps to its end in tests)
  const S = items.length * step;
  const base = stripTranslate() - (W + cardW); // = (drift + pos) mod S − S
  const expected = hiddenForExit(cardXs(cards.length, S, base + S, 0), cardW);
  const hiddenIdx = cards.flatMap((c, i) =>
    require("react-native").StyleSheet.flatten(c.props.style)?.opacity === 0 ? [i] : [],
  );
  expect(new Set(hiddenIdx)).toEqual(expected);
});

test("dragging during the entry is allowed and the entry still finishes", async () => {
  useFakeDecay();
  const create = jest.spyOn(PanResponder, "create");
  const { rerender } = await render(<Carousel items={items} visible={false} onPick={() => {}} />);
  await rerender(<Carousel items={items} visible onPick={() => {}} />);
  await advance(300);
  const pan = (): PanCfg => create.mock.calls.at(-1)![0];
  expect(pan().onMoveShouldSetPanResponder!({} as never, gesture({ dx: 30 }))).toBe(true);
  await grant(pan);
  await move(pan, 30);
  await release(pan, 30, 0);
  await advance(2000);
  // entry done: the slide is back at 0, so the strip sits at its drift/drag position
  expect(stripTranslate()).toBeGreaterThan(-items.length * step - 1);
  expect(stripTranslate()).toBeLessThan(W);
});

// ---- device timing: exact positions come back a frame late (native stopAnimation) ----
/** Like the native driver: stopAnimation's callback arrives ~a frame later, with the value at the moment it was asked. */
function deferStopAnimation() {
  const proto = Animated.Value.prototype as unknown as {
    stopAnimation(cb?: (v: number) => void): void;
    __getValue(): number;
  };
  const real = proto.stopAnimation;
  jest.spyOn(proto, "stopAnimation").mockImplementation(function (this: typeof proto, cb?: (v: number) => void) {
    real.call(this);
    const v = this.__getValue();
    if (cb) setTimeout(() => cb(v), 16);
  });
}
const touchStart = () => act(async () => screen.getByTestId("home-carousel").props.onTouchStart?.({}));
const touchEnd = () => act(async () => screen.getByTestId("home-carousel").props.onTouchEnd?.({}));

/** Event log: every setValue, and when the fling (decay) and the drift (loop) start. On a device a setValue stops a running animation, so a start must come after the late read has landed. */
function eventLog() {
  const log: string[] = [];
  const proto = Animated.Value.prototype as unknown as { setValue(v: number): void };
  const realSet = proto.setValue;
  jest.spyOn(proto, "setValue").mockImplementation(function (this: unknown, v: number) {
    log.push("set");
    realSet.call(this, v);
  });
  const realLoop = Animated.loop;
  jest.spyOn(Animated, "loop").mockImplementation((anim, cfg) => {
    const l = realLoop(anim, cfg);
    return { ...l, start: (cb?: Parameters<Animated.CompositeAnimation["start"]>[0]) => (log.push("drift"), l.start(cb)), stop: l.stop.bind(l) };
  });
  return log;
}

test("a quick flick that lifts before the drift's position comes back glides only after it lands", async () => {
  const { pan } = await draggable();
  deferStopAnimation();
  await touchStart();
  await grant(pan);
  await move(pan, 30);
  const log = eventLog();
  const realDecay = Animated.decay as jest.Mock;
  const inner = realDecay.getMockImplementation()!;
  realDecay.mockImplementation((v, cfg) => {
    const d = inner(v, cfg);
    return { ...d, start: (cb?: Parameters<Animated.CompositeAnimation["start"]>[0]) => (log.push("glide"), d.start(cb)) };
  });
  await release(pan, 30, 1.2); // before the 16 ms read lands
  await advance(20);
  expect(log).toContain("glide");
  expect(log.lastIndexOf("glide")).toBeGreaterThan(log.lastIndexOf("set"));
});

test("a very short tap restarts the drift only after its reset lands (no crawl, no freeze)", async () => {
  await draggable();
  deferStopAnimation();
  const log = eventLog();
  await touchStart();
  await touchEnd(); // lifted before the fold's read arrived
  await advance(20);
  expect(log).toContain("drift");
  expect(log.lastIndexOf("drift")).toBeGreaterThan(log.lastIndexOf("set"));
});

test("grabbing mid-glide doesn't jump back while the glide's position is read", async () => {
  const { pan } = await draggable();
  await grant(pan);
  await release(pan, 40, 1);
  await advance(200);
  deferStopAnimation();
  const before = stripTranslate();
  await touchStart();
  await grant(pan);
  await move(pan, 10); // inside the read window
  expect(stripTranslate()).toBeGreaterThanOrEqual(before - 1);
  await advance(20);
  expect(stripTranslate()).toBeCloseTo(before + 10);
});

test("a glide that settles under a resting finger doesn't start the drift under it", async () => {
  const { pan } = await draggable();
  deferStopAnimation();
  await grant(pan);
  await release(pan, 40, 1);
  await advance(510); // the glide settles; its exact position is being read
  const loop = jest.spyOn(Animated, "loop");
  await touchStart(); // finger lands in that window and stays
  await advance(40);
  expect(loop).not.toHaveBeenCalled();
});

test("touching right after the entry shows the cards that were waiting (no holes to drag into view)", async () => {
  const { pan } = await draggable(); // entry finished, some cards still waiting to be revealed
  expect(hiddenCards().length).toBeGreaterThan(0);
  await touchStart();
  await grant(pan);
  expect(hiddenCards()).toHaveLength(0);
});

test("a fling from a real touch (finger down, then released) glides", async () => {
  const { pan } = await draggable();
  await touchStart();
  await grant(pan);
  await move(pan, 40);
  await release(pan, 40, 1.2); // the release arrives before onTouchEnd
  expect(decays.length).toBeGreaterThan(0);
});
