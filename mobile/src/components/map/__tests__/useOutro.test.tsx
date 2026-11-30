import { act, renderHook } from "@testing-library/react-native";
import { AccessibilityInfo, Animated } from "react-native";
import { useOutro } from "../useOutro";

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

function setup(over: { hudShown?: boolean; visible?: boolean } = {}) {
  const zoomIn = jest.fn();
  const onDone = jest.fn();
  const hud = new Animated.Value(1);
  const hook = renderHook(
    ({ visible, hudShown }: { visible: boolean; hudShown: boolean }) =>
      useOutro({ visible, hud, hudShown, zoomIn, onDone }),
    { initialProps: { visible: over.visible ?? true, hudShown: over.hudShown ?? true } },
  );
  return { hook, zoomIn, onDone };
}

test("closes: hudOut → fade → reveal → onDone", async () => {
  const { hook, zoomIn, onDone } = setup();
  const { result } = await hook;
  expect(result.current.phase).toBe("idle");
  await act(async () => result.current.close());
  await advance(0);
  expect(result.current.phase).toBe("hudOut");
  await advance(300);
  expect(result.current.phase).toBe("fade");
  expect(zoomIn).toHaveBeenCalledTimes(1);
  expect(zoomIn).toHaveBeenCalledWith(700);
  await advance(700);
  expect(result.current.phase).toBe("reveal");
  expect(onDone).not.toHaveBeenCalled();
  await advance(400);
  expect(onDone).toHaveBeenCalledTimes(1);
});

test("no HUD yet: skips the HUD exit", async () => {
  const { hook, zoomIn } = setup({ hudShown: false });
  const { result } = await hook;
  await act(async () => result.current.close());
  await advance(0);
  expect(result.current.phase).toBe("fade");
  expect(zoomIn).toHaveBeenCalledWith(700);
});

test("repeated close is ignored", async () => {
  const { hook, zoomIn, onDone } = setup();
  const { result } = await hook;
  await act(async () => {
    result.current.close();
    result.current.close();
  });
  await advance(100);
  await act(async () => result.current.close());
  await advance(2000);
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(zoomIn).toHaveBeenCalledTimes(1);
});

test("reduced motion: no zoom", async () => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  const { hook, zoomIn, onDone } = setup();
  const { result } = await hook;
  await act(async () => result.current.close());
  await advance(2000);
  expect(zoomIn).not.toHaveBeenCalled();
  expect(onDone).toHaveBeenCalledTimes(1);
});

test("unmount mid-close never calls onDone", async () => {
  const { hook, onDone } = setup();
  const { result, unmount } = await hook;
  await act(async () => result.current.close());
  await advance(500);
  await unmount();
  await advance(2000);
  expect(onDone).not.toHaveBeenCalled();
});

test("reopening resets to idle", async () => {
  const { hook, onDone } = setup();
  const { result, rerender } = await hook;
  await act(async () => result.current.close());
  await advance(2000);
  expect(onDone).toHaveBeenCalledTimes(1);
  await rerender({ visible: false, hudShown: true });
  await rerender({ visible: true, hudShown: true });
  expect(result.current.phase).toBe("idle");
  await act(async () => result.current.close());
  await advance(2000);
  expect(onDone).toHaveBeenCalledTimes(2);
});
