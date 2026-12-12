import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { useFakeTiming } from "../../test/fakeTiming";
import Home from "../../app/index";

// Home with no events on today: there's no card, and everything else works as before
jest.mock("../data/mock", () => ({ ...jest.requireActual("../data/mock"), events: [] }));
jest.mock("expo-router", () => {
  const React = require("react");
  return {
    useRouter: () => ({ push: jest.fn() }),
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
  };
});
jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  useFakeTiming();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test("no events: no card, carousel still works", async () => {
  await render(<Home />);
  await act(async () => void jest.advanceTimersByTime(6000));
  expect(screen.queryByTestId("events-card")).toBeNull();
  expect(screen.getByTestId("home-carousel").props.pointerEvents).toBe("auto");
});
