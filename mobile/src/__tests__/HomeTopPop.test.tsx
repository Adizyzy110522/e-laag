import { act, render, screen, within } from "@testing-library/react-native";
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
// An update is waiting, so Home's update icon is there from the start.
jest.mock("../data/updates", () => ({
  useUpdates: () => ({ icon: "available", progress: 0, tapIcon: jest.fn() }),
}));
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

test("the update icon sits just left of Report to Dev, isn't part of the jump, and pops in once the row has landed", async () => {
  await render(<Home />);
  const wrap = within(screen.getByTestId("icons-wrap"));
  const ids = wrap.getAllByTestId(/^(update-icon|top-pop-\d+)$/).map((el) => el.props.testID as string);
  const n = items().length;
  expect(ids).toEqual(["update-icon", `top-pop-${n - 2}`, `top-pop-${n - 1}`]);
  const scale = () => (StyleSheet.flatten(screen.getByTestId("update-icon").props.style) as { transform: { scale: number }[] }).transform[0].scale;
  expect(scale()).toBe(0);
  await act(async () => void jest.advanceTimersByTime(8000)); // the row lands
  expect(scale()).toBe(0);
  await act(async () => void jest.advanceTimersByTime(1000)); // then the icon pops in
  expect(scale()).toBe(1);
});
