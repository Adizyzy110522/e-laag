import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Animated, PanResponder, type PanResponderGestureState } from "react-native";
import { useFakeTiming } from "../../../../test/fakeTiming";
import { AreasHandle, swipeIntent } from "../AreasHandle";

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  useFakeTiming();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const flush = () => act(async () => {});
const one = new Animated.Value(1);

test("swipeIntent: up opens, down closes, small moves do nothing", () => {
  expect(swipeIntent(-50, 0, false)).toBe("open");
  expect(swipeIntent(-10, -0.8, false)).toBe("open");
  expect(swipeIntent(-10, 0, false)).toBeNull();
  expect(swipeIntent(50, 0, true)).toBe("close");
  expect(swipeIntent(-50, 0, true)).toBeNull();
});

test("closed: chevron up, SHOW AREAS, bobbing", async () => {
  const loop = jest.spyOn(Animated, "loop");
  await render(<AreasHandle open={false} enabled opacity={one} onToggle={() => {}} />);
  await flush();
  expect(screen.getByText("SHOW AREAS")).toBeTruthy();
  expect(loop).toHaveBeenCalled();
});

test("open: CLOSE AREAS, no bob", async () => {
  const loop = jest.spyOn(Animated, "loop");
  await render(<AreasHandle open enabled opacity={one} onToggle={() => {}} />);
  await flush();
  expect(screen.getByText("CLOSE AREAS")).toBeTruthy();
  expect(loop).not.toHaveBeenCalled();
});

test("tap toggles", async () => {
  const onToggle = jest.fn();
  await render(<AreasHandle open={false} enabled opacity={one} onToggle={onToggle} />);
  await fireEvent.press(screen.getByLabelText("Show areas"));
  expect(onToggle).toHaveBeenCalledTimes(1);
});

test("swipe up opens", async () => {
  // PanResponder computes the gesture from native touch history, so drive its config directly
  const create = jest.spyOn(PanResponder, "create");
  const onToggle = jest.fn();
  await render(<AreasHandle open={false} enabled opacity={one} onToggle={onToggle} />);
  const cfg = create.mock.calls.at(-1)![0];
  const g = { dx: 0, dy: -60, vx: 0, vy: 0 } as PanResponderGestureState;
  expect(cfg.onMoveShouldSetPanResponder!({} as never, g)).toBe(true);
  await act(async () => cfg.onPanResponderRelease!({} as never, g));
  expect(onToggle).toHaveBeenCalledTimes(1);
});

test("a sideways drag isn't claimed", async () => {
  const create = jest.spyOn(PanResponder, "create");
  await render(<AreasHandle open={false} enabled opacity={one} onToggle={() => {}} />);
  const cfg = create.mock.calls.at(-1)![0];
  const g = { dx: 40, dy: -10, vx: 0, vy: 0 } as PanResponderGestureState;
  expect(cfg.onMoveShouldSetPanResponder!({} as never, g)).toBe(false);
});

test("disabled ignores touches", async () => {
  await render(<AreasHandle open={false} enabled={false} opacity={one} onToggle={() => {}} />);
  expect(screen.getByTestId("areas-handle").props.pointerEvents).toBe("none");
});

test("no bob while Home isn't active (another page is showing)", async () => {
  const loop = jest.spyOn(Animated, "loop");
  await render(<AreasHandle open={false} enabled active={false} opacity={one} onToggle={() => {}} />);
  await flush();
  expect(loop).not.toHaveBeenCalled();
});
