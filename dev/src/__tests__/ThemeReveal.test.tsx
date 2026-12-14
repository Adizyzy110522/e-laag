import { StrictMode } from "react";
import { Animated, Pressable, Text } from "react-native";
import * as RN from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { captureRef } from "react-native-view-shot";
import * as phoneStore from "../phoneStore";
import { capture, measureCentre } from "../capture";
import { revealRadius } from "../components/ThemeReveal";
import { ThemeProvider, useTheme, useThemeMode } from "../theme";
import { fakeTiming } from "../../test/fakeTiming";

const shot = jest.mocked(captureRef);

// Stands in for the switch's live copy: shows which look it's drawn in.
function OnTop() {
  return <Text testID="on-top">{useTheme().background}</Text>;
}

function Probe() {
  const { setDark } = useThemeMode();
  return (
    <>
      <Text testID="bg">{useTheme().background}</Text>
      <Pressable testID="go-dark-top" onPress={() => setDark(true, { x: 10, y: 10 }, <OnTop />)} />
      <Pressable testID="go-dark" onPress={() => setDark(true, { x: 10, y: 10 })} />
      <Pressable testID="go-light" onPress={() => setDark(false, { x: 10, y: 10 })} />
    </>
  );
}

const DARK = "#171717";
const LIGHT = "#F6F4F1";
const tick = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const noOverlay = () => {
  expect(screen.queryByTestId("theme-reveal-old")).toBeNull();
  expect(screen.queryByTestId("theme-reveal-new")).toBeNull();
};

describe("revealRadius", () => {
  it("reaches the farthest corner", () => {
    expect(revealRadius({ x: 0, y: 0 }, 300, 400)).toBe(500);
    expect(revealRadius({ x: 150, y: 200 }, 300, 400)).toBe(250);
  });
});

describe("capture", () => {
  afterEach(() => jest.useRealTimers());

  it("gives up after a second", async () => {
    jest.useFakeTimers();
    shot.mockImplementationOnce(() => new Promise(() => {}));
    const p = capture({ current: {} } as never);
    jest.advanceTimersByTime(1000);
    await expect(p).rejects.toThrow();
  });
});

describe("measureCentre", () => {
  it("finds the middle of a view on screen", async () => {
    const ref = { current: { measureInWindow: (cb: (...n: number[]) => void) => cb(100, 50, 58, 30) } };
    await expect(measureCentre(ref as never)).resolves.toEqual({ x: 129, y: 65 });
  });

  it("gives nothing when the view can't be measured", async () => {
    const ref = { current: { measureInWindow: (cb: (...n: number[]) => void) => cb(0, 0, 0, 0) } };
    await expect(measureCentre(ref as never)).resolves.toBeUndefined();
    await expect(measureCentre({ current: null } as never)).resolves.toBeUndefined();
  });

  it("gives nothing when the phone never answers, so the switch still works", async () => {
    jest.useFakeTimers();
    const ref = { current: { measureInWindow: () => {} } };
    const p = measureCentre(ref as never);
    jest.advanceTimersByTime(100);
    await expect(p).resolves.toBeUndefined();
    jest.useRealTimers();
  });
});

describe("the day/night reveal", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(RN, "useColorScheme").mockReturnValue("light");
    jest.spyOn(phoneStore, "readSetting").mockReturnValue(null);
    jest.spyOn(phoneStore, "writeSetting").mockImplementation(() => {});
    jest.spyOn(Animated, "timing").mockImplementation(fakeTiming);
    shot.mockReset();
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("lays the old picture over, swaps colours, grows the new picture, then goes live", async () => {
    shot.mockResolvedValueOnce("file:///old.png").mockResolvedValueOnce("file:///new.png");
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("go-dark"));
    await tick(0);
    expect(screen.getByTestId("theme-reveal-old").props.source).toEqual({ uri: "file:///old.png" });
    expect(screen.getByTestId("bg")).toHaveTextContent(LIGHT);
    await fireEvent(screen.getByTestId("theme-reveal-old"), "load");
    await tick(50);
    expect(screen.getByTestId("theme-reveal-new").props.source).toEqual({ uri: "file:///new.png" });
    expect(screen.getByTestId("bg")).toHaveTextContent(DARK);
    await tick(700);
    noOverlay();
    expect(shot).toHaveBeenCalledTimes(2);
    expect(phoneStore.writeSetting).toHaveBeenCalledWith("elaag-dev-theme", "dark");
  });

  it("draws the switch's live copy above both pictures, old look then new, and drops it when done", async () => {
    shot.mockResolvedValueOnce("file:///old.png").mockResolvedValueOnce("file:///new.png");
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.queryByTestId("on-top")).toBeNull();
    await fireEvent.press(screen.getByTestId("go-dark-top"));
    await tick(0);
    // Drawn after (so above) the old picture, still in the old look.
    const order = screen.getAllByTestId(/^theme-reveal-old$|^on-top$/).map((n) => n.props.testID);
    expect(order).toEqual(["theme-reveal-old", "on-top"]);
    expect(screen.getByTestId("on-top")).toHaveTextContent(LIGHT);
    await fireEvent(screen.getByTestId("theme-reveal-old"), "load");
    await tick(50);
    // Once the circle is growing, it wears the new look, still above the new picture.
    expect(screen.getAllByTestId(/^theme-reveal-new$|^on-top$/).map((n) => n.props.testID)).toEqual(["theme-reveal-new", "on-top"]);
    expect(screen.getByTestId("on-top")).toHaveTextContent(DARK);
    await tick(700);
    noOverlay();
    expect(screen.queryByTestId("on-top")).toBeNull();
  });

  it("no live copy when the first picture fails", async () => {
    shot.mockRejectedValueOnce(new Error("no picture"));
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("go-dark-top"));
    await tick(0);
    expect(screen.queryByTestId("on-top")).toBeNull();
    await tick(700);
    expect(screen.queryByTestId("on-top")).toBeNull();
  });

  it("falls back to the dip when the first picture fails", async () => {
    shot.mockRejectedValueOnce(new Error("no picture"));
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("go-dark"));
    await tick(0);
    expect(screen.getByTestId("theme-fade")).toBeTruthy();
    await tick(700);
    expect(screen.getByTestId("bg")).toHaveTextContent(DARK);
    noOverlay();
    expect(screen.queryByTestId("theme-fade")).toBeNull();
  });

  it("keeps the colours still until the old picture is actually on screen", async () => {
    shot.mockResolvedValue("file:///shot.png");
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("go-dark"));
    await tick(100);
    expect(screen.getByTestId("bg")).toHaveTextContent(LIGHT);
    await fireEvent(screen.getByTestId("theme-reveal-old"), "load");
    await tick(50);
    expect(screen.getByTestId("bg")).toHaveTextContent(DARK);
  });

  it("swaps anyway if the old picture never says it has loaded", async () => {
    shot.mockResolvedValue("file:///shot.png");
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("go-dark"));
    await tick(400);
    expect(screen.getByTestId("bg")).toHaveTextContent(DARK);
    for (let i = 0; i < 4; i++) await tick(400);
    noOverlay();
  });

  it("fades out of a failed second picture instead of cutting", async () => {
    shot.mockResolvedValueOnce("file:///old.png").mockRejectedValueOnce(new Error("no picture"));
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("go-dark"));
    await tick(0);
    await fireEvent(screen.getByTestId("theme-reveal-old"), "load");
    await tick(50);
    noOverlay();
    expect(screen.getByTestId("theme-fade")).toBeTruthy();
    expect(screen.getByTestId("bg")).toHaveTextContent(DARK);
    await tick(400);
    expect(screen.queryByTestId("theme-fade")).toBeNull();
  });

  it("still works after the provider's effects run twice (Fast Refresh, StrictMode)", async () => {
    shot.mockResolvedValue("file:///shot.png");
    await render(<StrictMode><ThemeProvider><Probe /></ThemeProvider></StrictMode>);
    await fireEvent.press(screen.getByTestId("go-dark"));
    for (let i = 0; i < 4; i++) await tick(400);
    noOverlay();
    expect(screen.getByTestId("bg")).toHaveTextContent(DARK);
  });

  it("ends on the last tap when tapped again mid-reveal", async () => {
    shot.mockResolvedValue("file:///shot.png");
    await render(<ThemeProvider><Probe /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("go-dark"));
    await tick(100);
    await fireEvent.press(screen.getByTestId("go-light"));
    for (let i = 0; i < 6; i++) await tick(400);
    noOverlay();
    expect(screen.getByTestId("bg")).toHaveTextContent(LIGHT);
  });

  it("closing mid-reveal is quiet", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    shot.mockResolvedValue("file:///shot.png");
    const view = await render(<ThemeProvider><Probe /></ThemeProvider>);
    await fireEvent.press(screen.getByTestId("go-dark"));
    await tick(20);
    await view.unmount();
    await tick(1000);
    expect(errors).not.toHaveBeenCalled();
  });
});
