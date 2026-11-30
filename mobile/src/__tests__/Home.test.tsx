import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Animated, BackHandler, Keyboard } from "react-native";
import { fakeTiming, useFakeTiming } from "../../test/fakeTiming";
import Home from "../../app/index";

// --- expo-router: push spy; focus effect that tests can re-run (blur + focus) ---
const mockPush = jest.fn();
const mockFocus = new Set<() => void>();
jest.mock("expo-router", () => {
  const React = require("react");
  return {
    useRouter: () => ({ push: mockPush }),
    useFocusEffect: (cb: () => void | (() => void)) => {
      React.useEffect(() => {
        let cleanup = cb();
        const refocus = () => {
          if (typeof cleanup === "function") cleanup();
          cleanup = cb();
        };
        mockFocus.add(refocus);
        return () => {
          mockFocus.delete(refocus);
          if (typeof cleanup === "function") cleanup();
        };
      }, [cb]);
    },
  };
});
jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);

let backHandlers: (() => boolean)[] = [];
let keyboardHide: (() => void)[] = [];

beforeEach(() => {
  jest.useFakeTimers();
  mockPush.mockClear();
  mockFocus.clear();
  backHandlers = [];
  keyboardHide = [];
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  useFakeTiming();
  jest.spyOn(BackHandler, "addEventListener").mockImplementation((_e, h) => {
    backHandlers.push(h as () => boolean);
    return { remove: () => (backHandlers = backHandlers.filter((x) => x !== h)) };
  });
  const realAdd = Keyboard.addListener.bind(Keyboard);
  jest.spyOn(Keyboard, "addListener").mockImplementation((e, h) => {
    if (e === "keyboardDidHide") {
      keyboardHide.push(h as () => void);
      return { remove: () => (keyboardHide = keyboardHide.filter((x) => x !== h)) } as never;
    }
    return realAdd(e, h);
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const settle = (ms = 6000) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
const input = () => screen.getByPlaceholderText("SEARCH HERE");
const type = (v: string) => act(async () => fireEvent.changeText(input(), v));
const back = () => act(async () => void backHandlers.at(-1)?.());
const refocus = () => act(async () => mockFocus.forEach((f) => f()));
const carousel = () => screen.getByTestId("home-carousel");

async function home() {
  await render(<Home />);
  await settle();
}

test("after the intro the carousel shows and is tappable", async () => {
  await home();
  expect(carousel().props.pointerEvents).toBe("auto");
  await act(async () => fireEvent.press(screen.getAllByTestId("carousel-card")[0]));
  await settle();
  expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/^\/place\//));
});

test("first character: list mode, carousel leaves", async () => {
  await home();
  await type("r");
  await settle();
  expect(screen.getByTestId("search-index")).toBeTruthy();
  expect(carousel().props.pointerEvents).toBe("none");
});

test("backspace to empty stays in list mode", async () => {
  await home();
  await type("r");
  await type("");
  await settle();
  expect(screen.getByTestId("search-index")).toBeTruthy();
});

test("keyboard hiding with empty text returns to idle", async () => {
  await home();
  await type("r");
  await type("");
  await settle();
  await act(async () => keyboardHide.forEach((h) => h()));
  await settle();
  expect(screen.queryByTestId("search-index")).toBeNull();
  expect(carousel().props.pointerEvents).toBe("auto");
});

test("Enter shows the grid; back returns to the list", async () => {
  await home();
  await type("resort");
  await settle();
  await act(async () => fireEvent(input(), "submitEditing"));
  await settle();
  expect(screen.getByText(/\d+ results?$/)).toBeTruthy();
  expect(screen.queryByTestId("search-index")).toBeNull();
  await back();
  await settle();
  expect(screen.getByTestId("search-index")).toBeTruthy();
  expect(input().props.value).toBe("resort");
});

test("back from the list goes idle", async () => {
  await home();
  await type("r");
  await settle();
  await back();
  await settle();
  expect(screen.queryByTestId("search-index")).toBeNull();
  expect(input().props.value).toBe("");
  expect(carousel().props.pointerEvents).toBe("auto");
});

test("typing while the areas panel is open closes it", async () => {
  await home();
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  await settle();
  expect(screen.getByText("CLOSE AREAS")).toBeTruthy();
  await type("r");
  await settle();
  expect(screen.getByText("SHOW AREAS")).toBeTruthy();
  expect(screen.getByTestId("search-index")).toBeTruthy();
});

test("back then type again mid-glide ends in list mode", async () => {
  await home();
  await type("r");
  await settle();
  await back();
  await settle(200);
  await type("b");
  await settle();
  expect(screen.getByTestId("search-index")).toBeTruthy();
  expect(carousel().props.pointerEvents).toBe("none");
});

test("handle ignores touches outside idle", async () => {
  await home();
  await type("r");
  await settle();
  expect(screen.getByTestId("areas-handle").props.pointerEvents).toBe("none");
});

test("coming back from a place opened via the list restores the list, carousel hidden", async () => {
  await home();
  await type("r");
  await settle();
  await act(async () => fireEvent.press(screen.getAllByTestId("search-row").at(-1)!));
  await settle();
  expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/^\/(place|area)\//));
  await refocus();
  await settle();
  expect(screen.getByTestId("search-index")).toBeTruthy();
  expect(carousel().props.pointerEvents).toBe("none");
});

// ---- strict order: the bar moves, then the carousel, then the content ----
const opacityOf = (id: string) => require("react-native").StyleSheet.flatten(screen.getByTestId(id).props.style).opacity;
const carouselShowing = () => carousel().props.pointerEvents === "auto";

test("Show Areas: the bar lifts first, then the carousel leaves, then the cards rise", async () => {
  await home();
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  await settle(300); // bar lifting
  expect(carouselShowing()).toBe(true);
  expect(opacityOf("area-matalom")).toBe(0);
  await settle(400); // t=700: bar done → carousel leaving
  expect(carouselShowing()).toBe(false);
  await settle(600); // t=1300: carousel still on its way out
  expect(opacityOf("area-matalom")).toBe(0);
  await settle(1000); // t=2300: carousel gone → cards risen
  expect(opacityOf("area-matalom")).toBe(1);
});

test("closing the areas: the cards go, then the bar settles, then the carousel comes back", async () => {
  await home();
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  await settle();
  await act(async () => fireEvent.press(screen.getByLabelText("Close areas")));
  await settle(1000); // cards gone (650), bar settling
  expect(carouselShowing()).toBe(false);
  await settle(400); // t=1400: bar settled (650 + 650) → carousel back
  expect(carouselShowing()).toBe(true);
});

test("typing: the bar rises, then the carousel leaves, then the list fades in", async () => {
  await home();
  await type("r");
  await settle(500); // bar rising
  expect(carouselShowing()).toBe(true);
  await settle(400); // t=900: bar up → carousel leaving
  expect(carouselShowing()).toBe(false);
  await settle(500); // t=1400: carousel still leaving
  expect(opacityOf("search-index-wrap")).toBe(0);
  await settle(1000); // t=2400: carousel gone → list in
  expect(opacityOf("search-index-wrap")).toBe(1);
});

test("back from the list: the list fades, the bar settles, then the carousel comes back", async () => {
  await home();
  await type("r");
  await settle();
  await back();
  await settle(700); // list gone (300), bar settling (750)
  expect(carouselShowing()).toBe(false);
  await settle(500); // t=1200: bar settled → carousel back
  expect(carouselShowing()).toBe(true);
});
