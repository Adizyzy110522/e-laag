import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { DEV_BADGE, DevOnlineBadge } from "../DevOnlineBadge";
import { useFakeTiming } from "../../../../test/fakeTiming";

// The badge only reads Dev's status; each test sets it.
let mockOnline: boolean | null = null;
jest.mock("../../../data/presence", () => ({ useDevOnline: () => mockOnline }));

const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const balloon = () => screen.queryByTestId("dev-online-balloon");
const dot = () => screen.queryByTestId("dev-online-dot");
// Long enough for the balloon to come in, stay and go.
const WHOLE_BALLOON = DEV_BADGE.fadeMs * 2 + DEV_BADGE.balloonMs + 10;

beforeEach(() => {
  jest.useFakeTimers();
  useFakeTiming();
  mockOnline = null;
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("shows nothing while Dev is offline or unknown", async () => {
  for (const v of [false, null]) {
    mockOnline = v;
    const view = await render(<DevOnlineBadge ready />);
    await advance(0);
    expect(dot()).toBeNull();
    expect(balloon()).toBeNull();
    await view.unmount();
  }
});

it("waits for Home's intro", async () => {
  mockOnline = true;
  const view = await render(<DevOnlineBadge ready={false} />);
  await advance(1000);
  expect(dot()).toBeNull();
  expect(balloon()).toBeNull();
  await view.rerender(<DevOnlineBadge ready />);
  await advance(0);
  expect(dot()).toBeTruthy();
  expect(balloon()).toBeTruthy();
});

it("the balloon says Dev is online and goes away by itself", async () => {
  mockOnline = true;
  await render(<DevOnlineBadge ready />);
  await advance(0);
  expect(screen.getByText("Dev is online!")).toBeTruthy();
  await advance(WHOLE_BALLOON);
  expect(balloon()).toBeNull();
  expect(dot()).toBeTruthy();
});

it("tapping the dot brings the balloon back", async () => {
  mockOnline = true;
  await render(<DevOnlineBadge ready />);
  await advance(WHOLE_BALLOON);
  expect(balloon()).toBeNull();
  await fireEvent.press(screen.getByLabelText("Dev is online"));
  await advance(0);
  expect(balloon()).toBeTruthy();
});

it("comes back when Dev comes online again, not on every check", async () => {
  mockOnline = true;
  const view = await render(<DevOnlineBadge ready />);
  await advance(WHOLE_BALLOON);
  // Another check that still says online: no new balloon.
  await view.rerender(<DevOnlineBadge ready />);
  await advance(0);
  expect(balloon()).toBeNull();
  // Offline, then online again: it pops.
  mockOnline = false;
  await view.rerender(<DevOnlineBadge ready />);
  await advance(0);
  mockOnline = true;
  await view.rerender(<DevOnlineBadge ready />);
  await advance(0);
  expect(balloon()).toBeTruthy();
});
