import { act, render, screen } from "@testing-library/react-native";
import { Animated, StyleSheet } from "react-native";
import { DOTS, EventDots } from "../EventDots";
import { useJsSpring } from "../../../../test/fakeTiming";

const H = 200; // the card's height in these tests
const drag = new Animated.Value(0);
const ui = (count: number, active: number, via: "auto" | "swipe" = "auto") => (
  <EventDots count={count} active={active} via={via} drag={drag} height={H} />
);
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
type Pose = { y: number; scale: number; opacity: number };
// Where a dot is drawn: its spot in the column, size and fade.
const pose = (el: { props: Record<string, any> }): Pose => {
  const st = StyleSheet.flatten(el.props.style as object) as {
    opacity: number;
    transform: ({ translateY: number } | { scale: number })[];
  };
  const y = (st.transform.find((t) => "translateY" in t) as { translateY: number }).translateY;
  const scale = (st.transform.find((t) => "scale" in t) as { scale: number }).scale;
  return { y, scale, opacity: st.opacity };
};
// The middle one of the three visible dots (the current event)
const middle = () => pose(screen.getAllByTestId("events-dot")[1]);
const near = (a: number, b: number) => Math.abs(a - b) < 0.01;

beforeEach(() => {
  jest.useFakeTimers();
  drag.setValue(0);
  useJsSpring();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("one event has no dots", async () => {
  await render(ui(1, 0));
  expect(screen.queryAllByTestId("events-dot")).toHaveLength(0);
});

it("two events show two dots, the current one solid and full size", async () => {
  await render(ui(2, 1));
  await advance(2000);
  const [a, b] = screen.getAllByTestId("events-dot").map(pose);
  expect(b).toMatchObject({ opacity: 1, scale: 1 });
  expect(a.opacity).toBeCloseTo(DOTS.faintOpacity);
  expect(a.y).toBeLessThan(b.y); // the first event's dot is above the second's
});

it("three or more events show a window of three: the middle solid, the others small and faint", async () => {
  await render(ui(7, 3));
  const dots = screen.getAllByTestId("events-dot");
  expect(dots).toHaveLength(3);
  const [above, mid, below] = dots.map(pose);
  expect(mid).toEqual({ y: 0, scale: 1, opacity: 1 });
  for (const [dot, y] of [[above, -DOTS.gap], [below, DOTS.gap]] as const) {
    expect(dot.y).toBe(y);
    expect(dot.opacity).toBeCloseTo(DOTS.faintOpacity);
    expect(dot.scale).toBeCloseTo(DOTS.faintScale);
  }
});

it("moving on: the dot below is still in its place at first, then springs up into the middle and goes solid", async () => {
  const r = await render(ui(5, 0));
  await r.rerender(ui(5, 1));
  const start = middle();
  expect(near(start.y, DOTS.gap)).toBe(true);
  expect(start.opacity).toBeCloseTo(DOTS.faintOpacity);
  await advance(2000);
  const end = middle();
  expect(near(end.y, 0)).toBe(true);
  expect(near(end.opacity, 1)).toBe(true);
});

it("the spring overshoots a little before it settles (the bounce)", async () => {
  const r = await render(ui(5, 0));
  await r.rerender(ui(5, 1));
  let lowest = Infinity;
  for (let k = 0; k < 60; k++) {
    await advance(16);
    lowest = Math.min(lowest, middle().y);
  }
  expect(lowest).toBeLessThan(-0.3); // went past the middle, upwards
  expect(lowest).toBeGreaterThan(-DOTS.gap / 2); // but only a little
});

it("going back starts one step higher and springs down", async () => {
  const r = await render(ui(5, 2));
  await r.rerender(ui(5, 1));
  expect(near(middle().y, -DOTS.gap)).toBe(true);
  await advance(2000);
  expect(near(middle().y, 0)).toBe(true);
});

it("from the last event round to the first counts as moving on", async () => {
  const r = await render(ui(4, 3));
  await r.rerender(ui(4, 0));
  expect(near(middle().y, DOTS.gap)).toBe(true);
});

it("while dragging, the dots follow the finger halfway", async () => {
  await render(ui(5, 1));
  await act(async () => drag.setValue(-H)); // a full card's height up
  expect(near(middle().y, -DOTS.gap * DOTS.follow)).toBe(true);
});

it("after a swipe they pick up from where the finger left them, then spring the rest of the way", async () => {
  const r = await render(ui(5, 1));
  await act(async () => drag.setValue(-H));
  // the card has moved on: the banner resets its drag in the same moment as the event changes
  await act(async () => {
    drag.setValue(0);
    r.rerender(ui(5, 2, "swipe"));
  });
  expect(near(middle().y, DOTS.gap * (1 - DOTS.follow))).toBe(true);
  await advance(2000);
  expect(near(middle().y, 0)).toBe(true);
});
