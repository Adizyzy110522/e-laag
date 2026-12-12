import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Animated, BackHandler, Keyboard } from "react-native";
import { fakeTiming, useFakeTiming } from "../../test/fakeTiming";
import Home from "../../app/index";
import { places } from "../data/mock";
import { withPlaces } from "../../test/withPlaces";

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

test("Show Areas: the carousel leaves as the bar lifts, then the cards rise", async () => {
  await home();
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  await settle(100); // bar lifting and carousel leaving together
  expect(carouselShowing()).toBe(false);
  await settle(500); // t=600: carousel still on its way out
  expect(opacityOf("area-matalom")).toBe(0);
  await settle(800); // t=1400: carousel gone (700) → cards risen (650)
  expect(opacityOf("area-matalom")).toBe(1);
});

test("closing the areas: the cards go, then the carousel enters as the bar settles", async () => {
  await home();
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  await settle();
  await act(async () => fireEvent.press(screen.getByLabelText("Close areas")));
  await settle(500); // cards going
  expect(carouselShowing()).toBe(false);
  await settle(300); // t=800: cards gone (650) → bar settling and carousel entering together
  expect(carouselShowing()).toBe(true);
});

// ---- events card (above the greeting) ----
// includes the hidden card too (it's hidden from screen readers while Areas or search is up)
const eventsCard = () => screen.getByTestId("events-card", { includeHiddenElements: true });

test("after the intro the events card shows, and opens All events with that event first", async () => {
  await home();
  expect(eventsCard().props.pointerEvents).toBe("auto");
  await act(async () => fireEvent.press(eventsCard()));
  await settle();
  expect(mockPush).toHaveBeenCalledWith("/events?first=bato-fiesta");
});

test("the events banner sits a little in from the screen's sides", async () => {
  await home();
  const wrap = screen.getByTestId("events-wrap");
  expect(wrap.props.style).toMatchObject({ left: 20, right: 20 });
});

test("card stops taking taps when Areas opens, and comes back when it closes", async () => {
  await home();
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  expect(eventsCard().props.pointerEvents).toBe("none");
  await settle();
  await back();
  await settle();
  expect(eventsCard().props.pointerEvents).toBe("auto");
});

test("closing the areas: the banner waits for the cards to go, then enters with the carousel", async () => {
  await home();
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  await settle();
  await act(async () => fireEvent.press(screen.getByLabelText("Close areas")));
  await settle(500); // cards still going: neither is back yet
  expect(eventsCard().props.pointerEvents).toBe("none");
  expect(carouselShowing()).toBe(false);
  await settle(300); // t=800: cards gone → banner and carousel enter together
  expect(eventsCard().props.pointerEvents).toBe("auto");
  expect(carouselShowing()).toBe(true);
});

test("card stops taking taps when typing, and comes back on back", async () => {
  await home();
  await type("r");
  expect(eventsCard().props.pointerEvents).toBe("none");
  await settle();
  await back();
  await settle();
  expect(eventsCard().props.pointerEvents).toBe("auto");
});

test("refocus recomputes today's events", async () => {
  await home();
  const now = Date.now();
  jest.setSystemTime(now + 60 * 24 * 3600 * 1000); // two months on: every sample event is over
  await refocus();
  await settle();
  expect(screen.queryByTestId("events-card")).toBeNull();
  jest.setSystemTime(now);
  await refocus();
  await settle();
  expect(eventsCard()).toBeTruthy();
});

test("with nothing on today, the card shows an event coming up and opens it", async () => {
  const d = new Date();
  const iso = (n: number) => {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  };
  const soon = {
    id: "bato-sinulog",
    areaId: "bato",
    title: "Bato Sinulog",
    images: [],
    start: iso(10),
    end: iso(12),
    details: "",
    activities: [],
    partnerPlaceIds: [],
    sponsors: [],
  };
  await render(withPlaces(places, <Home />, [soon]));
  await settle();
  expect(screen.getByText(/^Coming up · /)).toBeTruthy();
  await act(async () => fireEvent.press(eventsCard()));
  await settle();
  expect(mockPush).toHaveBeenCalledWith("/events?first=bato-sinulog");
});

test("the card's holder lets touches through to the search list below", async () => {
  await home();
  expect(screen.getByTestId("events-wrap").props.pointerEvents).toBe("box-none");
});

test("coming back to the app (not just to Home) recomputes today's events", async () => {
  const { AppState } = require("react-native");
  let onChange: ((s: string) => void) | undefined;
  jest.spyOn(AppState, "addEventListener").mockImplementation((_e: unknown, h: unknown) => {
    onChange = h as (s: string) => void;
    return { remove: () => {} };
  });
  await home();
  const now = Date.now();
  jest.setSystemTime(now + 60 * 24 * 3600 * 1000); // left open for two months: every sample is over
  await act(async () => onChange?.("active"));
  await settle();
  expect(screen.queryByTestId("events-card")).toBeNull();
  jest.setSystemTime(now);
});

test("search finds a place that only the backend's list has", async () => {
  const kape = { ...places[0], id: "matalom-99", name: "Kape Uno" };
  await render(withPlaces([...places, kape], <Home />));
  await settle();
  await type("kape");
  await settle();
  expect(screen.getByText("Kape Uno")).toBeTruthy();
});
