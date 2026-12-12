import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { useFakeTiming } from "../../test/fakeTiming";
import Home from "../../app/index";
import { TOP_POP } from "../components/home/topPop";

// Its own file: Home's full launch intro only plays on the app's first Home, so this file's
// first render is that launch.
jest.mock("expo-router", () => {
  const React = require("react");
  return {
    useRouter: () => ({ push: jest.fn() }),
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
  };
});
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  useFakeTiming();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const items = () => screen.getAllByTestId(/^top-pop-\d+$/);
const pose = (el: { props: Record<string, unknown> }) => {
  const st = StyleSheet.flatten(el.props.style as object) as { opacity: number; transform: { translateY: number }[] };
  return { y: st.transform[0].translateY, o: st.opacity };
};

test("at launch, each badge and icon waits below its spot, then has jumped up into place", async () => {
  await render(<Home />);
  const row = items();
  expect(row.length).toBeGreaterThanOrEqual(3); // at least one town, plus support and settings
  row.forEach((el) => expect(pose(el)).toEqual({ y: TOP_POP.rise, o: 0 }));
  await act(async () => void jest.advanceTimersByTime(8000));
  items().forEach((el) => expect(pose(el)).toEqual({ y: 0, o: 1 }));
});
