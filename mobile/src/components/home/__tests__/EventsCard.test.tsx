import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { PanResponder, type PanResponderGestureState } from "react-native";
import { Image } from "expo-image";
import { useFakeTiming } from "../../../../test/fakeTiming";
import { EVENTS, EventsCard, swipeTarget } from "../EventsCard";
import type { Event } from "../../../../../shared/events";

const ev = (id: string, title: string, images = [`https://img/${id}`]): Event => ({
  id,
  areaId: "bato",
  title,
  images,
  start: "2000-01-01",
  end: "2999-12-31",
  details: "",
  activities: [],
  partnerPlaceIds: [],
  sponsors: [],
});
const three = [ev("a", "A"), ev("b", "B"), ev("c", "C")];
const two = three.slice(0, 2);
const areaName = () => "Bato";

let prefetch: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  useFakeTiming();
  prefetch = jest.spyOn(Image, "prefetch").mockResolvedValue(true);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const advance = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const next = () => advance(EVENTS.intervalMs + EVENTS.slideMs);
// includes the hidden card too (it's hidden from screen readers while not visible)
const card = () => screen.getByTestId("events-card", { includeHiddenElements: true });
const label = () => card().props.accessibilityLabel as string;

function ui(events: Event[], visible = true, onPick = jest.fn()) {
  return <EventsCard events={events} areaName={areaName} visible={visible} height={120} onPick={onPick} />;
}

test("an event with no photos shows a calm calendar tile instead", async () => {
  await render(ui([ev("a", "A", [])]));
  expect(screen.getByTestId("photo-fallback")).toBeTruthy();
});

test("an event's first photo is the one shown", async () => {
  await render(ui([ev("a", "A", ["https://img/first", "https://img/second"])]));
  expect(screen.queryByTestId("photo-fallback")).toBeNull();
  expect([screen.getAllByTestId("kb-photo-base")[0].props.source].flat()).toEqual([{ uri: "https://img/first" }]);
});

test("renders nothing with no events", async () => {
  const r = await render(ui([]));
  expect(r.toJSON()).toBeNull();
});

test("shows the first event with area and date", async () => {
  await render(ui(three));
  expect(label()).toMatch(/^A, Bato · Until Dec 31$/);
});

test("one event: no dots and no change over time", async () => {
  await render(ui([three[0]]));
  await advance(20000);
  expect(label()).toMatch(/^A,/);
  expect(screen.queryAllByTestId("events-dot")).toHaveLength(0);
});

test("advances and wraps", async () => {
  await render(ui(three));
  expect(screen.getAllByTestId("events-dot")).toHaveLength(3);
  await next();
  expect(label()).toMatch(/^B,/);
  await next();
  await next();
  expect(label()).toMatch(/^A,/);
});

test("pauses while hidden", async () => {
  const r = await render(ui(three));
  await next();
  await r.rerender(ui(three, false));
  await advance(20000);
  await r.rerender(ui(three, true));
  expect(label()).toMatch(/^B,/);
});

test("not tappable while hidden", async () => {
  await render(ui(three, false));
  expect(card().props.pointerEvents).toBe("none");
});

test("tap calls onPick with the showing event", async () => {
  const onPick = jest.fn();
  await render(ui(three, true, onPick));
  await next();
  await act(async () => fireEvent.press(card()));
  expect(onPick).toHaveBeenCalledWith(three[1]);
});

test("shrinking the list keeps a valid slide", async () => {
  const r = await render(ui(three));
  await next();
  await next();
  expect(label()).toMatch(/^C,/);
  await r.rerender(ui(two));
  expect(label()).toMatch(/^A,/);
});

test("prefetches every event image", async () => {
  await render(ui(three));
  expect(prefetch).toHaveBeenCalledWith(three.map((e) => e.images[0]), "disk");
});

// ---- review fixes ----
test("hidden card lets touches through to what's underneath", async () => {
  const r = await render(ui(three, false));
  const wrap = () => screen.getByTestId("events-card-wrap", { includeHiddenElements: true });
  expect(wrap().props.pointerEvents).toBe("none");
  await r.rerender(ui(three, true));
  expect(wrap().props.pointerEvents).toBe("box-none");
});

test("hidden card is out of the screen reader's way", async () => {
  const r = await render(ui(three, false));
  const wrap = () => screen.getByTestId("events-card-wrap", { includeHiddenElements: true });
  expect(wrap().props.importantForAccessibility).toBe("no-hide-descendants");
  expect(wrap().props.accessibilityElementsHidden).toBe(true);
  await r.rerender(ui(three, true));
  expect(wrap().props.importantForAccessibility).toBe("auto");
  expect(wrap().props.accessibilityElementsHidden).toBe(false);
});

test("each slide has a solid backing, so an unloaded photo never shows the slide below", async () => {
  const { StyleSheet } = require("react-native");
  const { palette } = require("../../../theme/brand");
  await render(ui(three));
  await advance(EVENTS.intervalMs + EVENTS.slideMs / 2); // mid-fade: two slides
  const slides = screen.getAllByTestId("events-slide");
  expect(slides).toHaveLength(2);
  slides.forEach((s) => expect(StyleSheet.flatten(s.props.style).backgroundColor).toBe(palette.inkSurface));
});

// ---- swiping inside the card ----
type PanCfg = Parameters<typeof PanResponder.create>[0];
const gesture = (g: Partial<PanResponderGestureState>) => ({ dx: 0, dy: 0, vx: 0, vy: 0, ...g }) as PanResponderGestureState;
let create: jest.SpyInstance;
beforeEach(() => {
  create = jest.spyOn(PanResponder, "create");
});
const pan = (): PanCfg => create.mock.calls.at(-1)![0];
const grant = () => act(async () => pan().onPanResponderGrant!({} as never, gesture({})));
const release = (dx: number, vx = 0) => act(async () => pan().onPanResponderRelease!({} as never, gesture({ dx, vx })));
async function drag(dx: number, vx = 0) {
  await grant();
  await act(async () => pan().onPanResponderMove!({} as never, gesture({ dx })));
  await release(dx, vx);
  await advance(EVENTS.settleMs);
}
const claims = (dx: number, dy: number) => pan().onMoveShouldSetPanResponder!({} as never, gesture({ dx, dy }));

test("swipeTarget: past a quarter of the width, or a flick", () => {
  expect(swipeTarget(-100, 0, 300)).toBe(1);
  expect(swipeTarget(100, 0, 300)).toBe(-1);
  expect(swipeTarget(-40, 0, 300)).toBe(0);
  expect(swipeTarget(-20, -0.8, 300)).toBe(1);
  expect(swipeTarget(20, 0.8, 300)).toBe(-1);
});

test("drag left moves to the next event", async () => {
  await render(ui(three));
  await drag(-1000);
  expect(label()).toMatch(/^B,/);
});

test("drag right on the first wraps to the last", async () => {
  await render(ui(three));
  await drag(1000);
  expect(label()).toMatch(/^C,/);
});

test("short drag springs back", async () => {
  await render(ui(three));
  await drag(-10);
  expect(label()).toMatch(/^A,/);
});

test("swipe restarts the slideshow clock", async () => {
  await render(ui(three));
  await advance(EVENTS.intervalMs - 1000);
  await drag(-1000);
  expect(label()).toMatch(/^B,/);
  await advance(EVENTS.intervalMs - 100);
  expect(label()).toMatch(/^B,/);
  await advance(100 + EVENTS.slideMs);
  expect(label()).toMatch(/^C,/);
});

test("two events: either direction lands on the other", async () => {
  await render(ui(two));
  await drag(-1000);
  expect(label()).toMatch(/^B,/);
  await drag(-1000);
  expect(label()).toMatch(/^A,/);
  await drag(1000);
  expect(label()).toMatch(/^B,/);
});

test("a drag mid-fade cancels the fade", async () => {
  await render(ui(three));
  await advance(EVENTS.intervalMs + EVENTS.slideMs / 2);
  expect(screen.getAllByTestId("events-slide")).toHaveLength(2); // mid-fade
  await grant();
  // the drag row: previous, current, next, and no half-faded layer on top
  expect(screen.getAllByTestId("events-slide")).toHaveLength(3);
  await release(0);
  await advance(EVENTS.settleMs + EVENTS.slideMs);
  expect(label()).toMatch(/^A,/);
  expect(screen.getAllByTestId("events-slide")).toHaveLength(1);
});

test("pan only claims sideways drags while visible with 2+ events", async () => {
  const r = await render(ui(three));
  expect(claims(30, 2)).toBe(true);
  expect(claims(5, 30)).toBe(false);
  await r.rerender(ui(three, false));
  expect(claims(30, 2)).toBe(false);
  await r.rerender(ui([three[0]]));
  expect(claims(30, 2)).toBe(false);
});

test("tap after a swipe opens the new event", async () => {
  const onPick = jest.fn();
  await render(ui(three, true, onPick));
  await drag(-1000);
  await act(async () => fireEvent.press(card()));
  expect(onPick).toHaveBeenCalledWith(three[1]);
});

test("once claimed, the drag isn't handed over mid-swipe", async () => {
  await render(ui(three));
  expect(pan().onPanResponderTerminationRequest!({} as never, gesture({}))).toBe(false);
});

// Android drops the rest of a touch if the view under the finger is removed mid-gesture
test("the slide under the finger stays mounted when a drag starts", async () => {
  await render(ui(three));
  const before = screen.getAllByTestId("events-slide")[0];
  await grant();
  expect(screen.getAllByTestId("events-slide")).toContain(before);
});

test("the fading-in layer never takes touches, so a drag mid-fade can't lose its view", async () => {
  await render(ui(three));
  await advance(EVENTS.intervalMs + EVENTS.slideMs / 2);
  expect(screen.getByTestId("events-fade").props.pointerEvents).toBe("none");
});

test("a tap while a swipe is still gliding in opens the event arriving", async () => {
  const onPick = jest.fn();
  await render(ui(three, true, onPick));
  await grant();
  await act(async () => pan().onPanResponderMove!({} as never, gesture({ dx: -1000 })));
  await release(-1000); // no settle yet: B is still gliding in
  await act(async () => fireEvent.press(card()));
  expect(onPick).toHaveBeenCalledWith(three[1]);
});

test("an event that hasn't started reads 'Coming up' with its dates", async () => {
  jest.setSystemTime(new Date(2026, 11, 12, 12)); // Dec 12
  const soon = { ...ev("s", "Bato Sinulog"), start: "2027-01-05", end: "2027-01-14" };
  await render(ui([soon]));
  expect(screen.getByText("Coming up · Jan 5")).toBeTruthy();
  expect(screen.queryByText("Happening today")).toBeNull();
  expect(label()).toBe("Bato Sinulog, Bato · Jan 5 – Jan 14");
});

test("an event that's on reads 'Happening today'", async () => {
  await render(ui([ev("a", "A")]));
  expect(screen.getByText("Happening today")).toBeTruthy();
});

test("the banner has gently rounded corners and no side masks", async () => {
  await render(ui([ev("a", "A")]));
  expect(screen.queryByTestId("events-mask-left")).toBeNull();
  expect(screen.queryByTestId("events-mask-right")).toBeNull();
  const style = [card().props.style].flat(3);
  expect(style).toEqual(expect.arrayContaining([expect.objectContaining({ borderRadius: 6 })]));
});

test("the banner is the centrepiece of Home: it can grow up to 240 tall", () => {
  expect(EVENTS.cardH).toBe(240);
});

test("a heading sits above the card and moves with it; the wrap's height counts both", async () => {
  await render(<EventsCard events={three} areaName={areaName} visible height={200} heading="What's on" onPick={jest.fn()} />);
  expect(screen.getByText("What's on")).toBeTruthy();
  expect(wrapStyle().height).toBe(200 + EVENTS.headingH);
});

// ---- intro and outro: a subtle fade down into place, a fade up out ----
const wrapStyle = () => {
  const { StyleSheet } = require("react-native");
  return StyleSheet.flatten(screen.getByTestId("events-card-wrap", { includeHiddenElements: true }).props.style);
};
const lift = () => (wrapStyle().transform as { translateY: number }[])[0].translateY;

test("it fades down into place as soon as it's shown, with no wait", async () => {
  const r = await render(ui(three, false));
  expect(lift()).toBe(-EVENTS.rise); // waiting a little above its spot
  expect(wrapStyle().opacity).toBe(0);
  await r.rerender(ui(three, true));
  await advance(EVENTS.inMs);
  expect(lift()).toBe(0);
  expect(wrapStyle().opacity).toBe(1);
});

test("it fades up out of view when hidden", async () => {
  const r = await render(ui(three, true));
  await advance(EVENTS.inMs);
  await r.rerender(ui(three, false));
  await advance(EVENTS.outMs);
  expect(lift()).toBe(-EVENTS.rise);
  expect(wrapStyle().opacity).toBe(0);
});

// ---- the live banner: events slide up, each one running its own slideshow ----
test("the banner's timing: 6 s per event, 3 s per photo, a 700 ms slide", () => {
  expect(EVENTS.intervalMs).toBe(6000);
  expect(EVENTS.photoMs).toBe(3000);
  expect(EVENTS.slideMs).toBe(700);
});

test("the next event starts its slide-up exactly one card-height below, then takes over", async () => {
  const { StyleSheet } = require("react-native");
  const ty = (id: string) =>
    (StyleSheet.flatten(screen.getByTestId(id).props.style).transform as Record<string, number>[]).find((x) => "translateY" in x)!
      .translateY;
  await render(ui(three));
  await advance(EVENTS.intervalMs); // the slide has just begun
  expect(ty("events-fade")).toBe(120); // parked just below the card (120 tall)
  expect(ty("events-current")).toBe(0);
  await advance(EVENTS.slideMs);
  expect(screen.queryByTestId("events-fade")).toBeNull();
  expect(ty("events-current")).toBe(0);
  expect(label()).toMatch(/^B,/);
});

test("each event runs its own photo slideshow, which advances within its 6 s", async () => {
  await render(ui([ev("a", "A", ["https://img/1", "https://img/2"]), ev("b", "B")]));
  await advance(EVENTS.photoMs + 900);
  expect(JSON.stringify(screen.getAllByTestId("kb-photo-base")[0].props.source)).toContain("https://img/2");
  expect(label()).toMatch(/^A,/);
});

test("a hidden banner's slideshow stands still", async () => {
  await render(ui([ev("a", "A", ["https://img/1", "https://img/2"])], false));
  await advance(EVENTS.photoMs * 3);
  expect(JSON.stringify(screen.getAllByTestId("kb-photo-base", { includeHiddenElements: true })[0].props.source)).toContain("https://img/1");
});
