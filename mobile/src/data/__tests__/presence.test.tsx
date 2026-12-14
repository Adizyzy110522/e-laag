import { Text } from "react-native";
import { AppState } from "react-native";
import { act, render, screen } from "@testing-library/react-native";
import { LIVE } from "../liveLine";
import { PresenceProvider, useContentVersion, useDevOnline, useLiveDevStatus, usePresenceNote } from "../presence";

// A screen in view: expo-router's focus effect runs like a plain mount effect here.
jest.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void | (() => void)) => require("react").useEffect(cb, []),
}));

function Screen() {
  useLiveDevStatus();
  return null;
}

function Status() {
  const v = useDevOnline();
  return <Text testID="status">{String(v)}</Text>;
}

// A pretend line: counts opens and closes, and lets the test speak for the backend.
function line() {
  const l = {
    opens: 0,
    closes: 0,
    say: (_v: boolean) => {},
    down: () => {},
    version: (_v: number) => {},
    openLine: (onStatus: (v: boolean) => void, onDown: () => void = () => {}, onVersion: (v: number) => void = () => {}) => {
      l.opens++;
      l.say = onStatus;
      l.down = onDown;
      l.version = onVersion;
      return () => {
        l.closes++;
      };
    },
  };
  return l;
}

let appState: ((s: string) => void)[] = [];
beforeEach(() => {
  jest.useFakeTimers();
  appState = [];
  jest.spyOn(AppState, "addEventListener").mockImplementation((_e, fn: any) => {
    appState.push(fn);
    return { remove: () => {} } as any;
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("opens no line until a screen asks", async () => {
  const l = line();
  await render(<PresenceProvider openLine={l.openLine}><Status /></PresenceProvider>);
  expect(l.opens).toBe(0);
});

it("one line for Home and Report together", async () => {
  const l = line();
  await render(<PresenceProvider openLine={l.openLine}><Screen /><Screen /></PresenceProvider>);
  expect(l.opens).toBe(1);
});

it("the line stays through a quick Home → Report move", async () => {
  const l = line();
  const view = await render(<PresenceProvider openLine={l.openLine}><Screen key="home" /></PresenceProvider>);
  await view.rerender(<PresenceProvider openLine={l.openLine}><Screen key="report" /></PresenceProvider>);
  await act(async () => jest.advanceTimersByTime(LIVE.graceMs * 2));
  expect(l.opens).toBe(1);
  expect(l.closes).toBe(0);
});

it("the line closes 2 s after the last screen leaves", async () => {
  const l = line();
  const view = await render(<PresenceProvider openLine={l.openLine}><Screen /></PresenceProvider>);
  await view.rerender(<PresenceProvider openLine={l.openLine}>{null}</PresenceProvider>);
  await act(async () => jest.advanceTimersByTime(LIVE.graceMs - 1));
  expect(l.closes).toBe(0);
  await act(async () => jest.advanceTimersByTime(1));
  expect(l.closes).toBe(1);
});

it("the line closes when the app goes to the background and reopens when it's back", async () => {
  const l = line();
  await render(<PresenceProvider openLine={l.openLine}><Screen /></PresenceProvider>);
  await act(async () => appState.forEach((f) => f("background")));
  expect(l.closes).toBe(1);
  await act(async () => appState.forEach((f) => f("active")));
  expect(l.opens).toBe(2);
});

it("the line's news updates useDevOnline", async () => {
  const l = line();
  await render(<PresenceProvider openLine={l.openLine}><Screen /><Status /></PresenceProvider>);
  expect(screen.getByTestId("status").props.children).toBe("null");
  await act(async () => l.say(true));
  expect(screen.getByTestId("status").props.children).toBe("true");
  await act(async () => l.say(false));
  expect(screen.getByTestId("status").props.children).toBe("false");
});

let note: (v: boolean | null) => void = () => {};
function Note() {
  note = usePresenceNote();
  return null;
}

it("while the line is talking, a slower check-in can't overwrite it", async () => {
  const l = line();
  await render(<PresenceProvider openLine={l.openLine}><Screen /><Status /><Note /></PresenceProvider>);
  await act(async () => l.say(true));
  // A check-in that left before the flip lands afterwards with the old answer.
  await act(async () => note(false));
  expect(screen.getByTestId("status").props.children).toBe("true");
  await act(async () => note(null));
  expect(screen.getByTestId("status").props.children).toBe("true");
});

it("check-ins count again once the line has closed", async () => {
  const l = line();
  const view = await render(<PresenceProvider openLine={l.openLine}><Screen /><Status /><Note /></PresenceProvider>);
  await act(async () => l.say(true));
  await view.rerender(<PresenceProvider openLine={l.openLine}><Status /><Note /></PresenceProvider>);
  await act(async () => jest.advanceTimersByTime(LIVE.graceMs));
  await act(async () => note(false));
  expect(screen.getByTestId("status").props.children).toBe("false");
});

it("a check-in still counts while the line is open but hasn't said anything yet", async () => {
  const l = line();
  await render(<PresenceProvider openLine={l.openLine}><Screen /><Status /><Note /></PresenceProvider>);
  await act(async () => note(true));
  expect(screen.getByTestId("status").props.children).toBe("true");
});

it("once the line drops, check-ins count again until it speaks", async () => {
  const l = line();
  await render(<PresenceProvider openLine={l.openLine}><Screen /><Status /><Note /></PresenceProvider>);
  await act(async () => l.say(true));
  // The network blinks: the line is down and retrying, so it can't hear Dev go offline.
  await act(async () => l.down());
  await act(async () => note(false));
  expect(screen.getByTestId("status").props.children).toBe("false");
  // Back up: the line's word is the freshest again.
  await act(async () => l.say(true));
  await act(async () => note(false));
  expect(screen.getByTestId("status").props.children).toBe("true");
});

it("a content version heard on the line reaches every listener", async () => {
  const l = line();
  const heard: number[] = [];
  function Listener() {
    useContentVersion((v) => heard.push(v));
    return null;
  }
  const view = await render(<PresenceProvider openLine={l.openLine}><Screen /><Listener /><Listener /></PresenceProvider>);
  await act(async () => l.version(49));
  expect(heard).toEqual([49, 49]);
  // A listener that has gone hears nothing more.
  await view.rerender(<PresenceProvider openLine={l.openLine}><Screen /></PresenceProvider>);
  await act(async () => l.version(50));
  expect(heard).toEqual([49, 49]);
});
