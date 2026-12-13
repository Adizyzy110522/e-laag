import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { UpdateIcon } from "../UpdateIcon";
import { useFakeTiming } from "../../../../test/fakeTiming";

// The icon only reads the Updates layer; each test sets what it says.
let mockState = { icon: "hidden", progress: 0, tapIcon: jest.fn(async () => {}) };
jest.mock("../../../data/updates", () => ({ useUpdates: () => mockState }));

const set = (s: Partial<typeof mockState>) => (mockState = { ...mockState, ...s });
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const opacityOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).opacity as number;

async function show(ready = true) {
  const r = await render(<UpdateIcon ready={ready} />);
  await advance(0);
  return r;
}

beforeEach(() => {
  jest.useFakeTimers();
  useFakeTiming();
  mockState = { icon: "hidden", progress: 0, tapIcon: jest.fn(async () => {}) };
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("hidden renders nothing", async () => {
  await show();
  expect(screen.queryByTestId("update-icon")).toBeNull();
});

it("available has the label 'Update available, tap to download' and a tap calls tapIcon", async () => {
  set({ icon: "available" });
  await show();
  await fireEvent.press(screen.getByLabelText("Update available, tap to download"));
  expect(mockState.tapIcon).toHaveBeenCalled();
});

it("available keeps glowing: the white look's opacity reaches 1 then goes back to 0", async () => {
  set({ icon: "available" });
  await show();
  const seen = new Set<number>();
  for (let i = 0; i < 40; i++) {
    await advance(100);
    seen.add(opacityOf("update-glow"));
  }
  expect(seen.has(1)).toBe(true);
  expect(seen.has(0)).toBe(true);
});

it("availableCalm doesn't glow", async () => {
  set({ icon: "availableCalm" });
  await show();
  for (let i = 0; i < 30; i++) {
    await advance(100);
    expect(opacityOf("update-glow")).toBe(0);
  }
});

it("waits for Home's top row before popping in", async () => {
  set({ icon: "available" });
  const r = await show(false);
  expect(StyleSheet.flatten(screen.getByTestId("update-icon").props.style).transform).toEqual([{ scale: 0 }]);
  await r.rerender(<UpdateIcon ready />);
  await advance(1000);
  expect(StyleSheet.flatten(screen.getByTestId("update-icon").props.style).transform).toEqual([{ scale: 1 }]);
});

it("downloading: a tap shows 'DOWNLOADING UPDATES · 42%' for progress 0.42, and it updates to 43%", async () => {
  set({ icon: "downloading", progress: 0.42 });
  const r = await show();
  expect(screen.getByLabelText("Downloading updates, 42 percent")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("update-icon-button"));
  expect(screen.getByText("DOWNLOADING UPDATES · 42%")).toBeTruthy();
  set({ progress: 0.43 });
  await r.rerender(<UpdateIcon ready />);
  expect(screen.getByText("DOWNLOADING UPDATES · 43%")).toBeTruthy();
  expect(mockState.tapIcon).not.toHaveBeenCalled();
});

it("the bubble closes 4 s after the last change", async () => {
  set({ icon: "downloading", progress: 0.1 });
  const r = await show();
  await fireEvent.press(screen.getByTestId("update-icon-button"));
  await advance(3000);
  set({ progress: 0.2 });
  await r.rerender(<UpdateIcon ready />);
  await advance(3000);
  expect(screen.getByText("DOWNLOADING UPDATES · 20%")).toBeTruthy();
  await advance(1100);
  expect(screen.queryByText(/DOWNLOADING UPDATES/)).toBeNull();
});

it("a second tap closes the bubble", async () => {
  set({ icon: "downloading", progress: 0.5 });
  await show();
  await fireEvent.press(screen.getByTestId("update-icon-button"));
  await fireEvent.press(screen.getByTestId("update-icon-button"));
  expect(screen.queryByText(/DOWNLOADING UPDATES/)).toBeNull();
});

it("done shows a check, then fades away when the icon goes hidden", async () => {
  set({ icon: "done" });
  const r = await show();
  expect(screen.getByTestId("update-done")).toBeTruthy();
  set({ icon: "hidden" });
  await r.rerender(<UpdateIcon ready />);
  await advance(1000);
  expect(screen.queryByTestId("update-icon")).toBeNull();
});

it("the bubble has room for its text instead of taking the small icon's width", async () => {
  set({ icon: "downloading", progress: 0.5 });
  await show();
  await fireEvent.press(screen.getByTestId("update-icon-button"));
  const style = StyleSheet.flatten(screen.getByTestId("update-bubble").props.style);
  expect(style.width).toBeGreaterThanOrEqual(300);
});
