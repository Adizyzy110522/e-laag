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

test("Show Areas: the carousel leaves, then the cards rise", async () => {
  await home();
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  await settle(100); // carousel leaving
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

// ---- the layout: search at the top, the banner in the middle, the carousel low ----
const { StyleSheet: SS } = require("react-native");
const styleOf = (id: string) => SS.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);
const shiftOf = (id: string) =>
  ((styleOf(id).transform ?? []) as Record<string, number>[]).reduce((sum, t) => sum + (t.translateY ?? 0), 0);

test("search at the top, then the banner, then the carousel, with even space between", async () => {
  await home();
  const barBottom = styleOf("home-search").top + 50;
  const bannerTop = styleOf("events-wrap").top;
  const bannerBottom = bannerTop + styleOf("events-card-wrap").height; // its label and the card
  const carouselLabelTop = styleOf("carousel-label").top;
  expect(barBottom).toBeLessThan(bannerTop);
  expect(bannerBottom).toBeLessThan(carouselLabelTop);
  const above = bannerTop - barBottom;
  const below = carouselLabelTop - bannerBottom;
  expect(Math.abs(above - below)).toBeLessThanOrEqual(1);
  expect(above).toBeGreaterThanOrEqual(32);
});

test("the badges and Show Areas follow the towns the owner set in Dev: order, hidden towns, logos", async () => {
  const logo = "https://api.test/v1/photos/1700000000000-abcdefgh.png";
  const cover = "https://api.test/v1/photos/1700000000001-covercov.jpg";
  const towns = [
    { id: "bato", name: "Bato", shown: true, cover },
    { id: "matalom", name: "Matalom", shown: false },
    { id: "tabango", name: "Tabango", shown: true, logo },
    { id: "hilongos", name: "Hilongos", shown: false },
  ];
  const tabangoPlace = { ...places[0], id: "tabango-1", areaId: "tabango", name: "Tabango Cove" };
  await render(withPlaces([...places, tabangoPlace], <Home />, [], towns));
  await settle();
  const ids = screen.getAllByTestId(/^badge-[a-z-]+$/).filter((n) => !n.props.testID.startsWith("badge-logo-")).map((n) => n.props.testID);
  expect(ids).toEqual(["badge-bato", "badge-tabango"]);
  expect(JSON.stringify(screen.getByTestId("badge-logo-tabango").props.source)).toContain(logo);
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  await settle();
  const cards = screen.getAllByTestId(/^area-[a-z-]+$/, { includeHiddenElements: true }).map((n) => n.props.testID);
  expect(cards).toEqual(["area-bato", "area-tabango"]);
});

test("Show Areas fits any number of towns: every card fades all the way in, and the list scrolls above the handle", async () => {
  const names = ["Matalom", "Bato", "Hilongos", "Tabango", "Villaba", "Palompon", "Merida"];
  const towns = names.map((n) => ({ id: n.toLowerCase(), name: n, shown: true }));
  await render(withPlaces(places, <Home />, [], towns));
  await settle();
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  await settle();
  for (const n of names) expect(styleOf(`area-${n.toLowerCase()}`).opacity).toBeCloseTo(1);
  // The cards sit in a scrolling list that stops above the Show Areas handle.
  expect(screen.getByTestId("areas-scroll", { includeHiddenElements: true })).toBeTruthy();
  expect(styleOf("areas-panel").bottom).toBeGreaterThan(0);
});

test("Show Areas says so when every town is hidden, and no badges are drawn", async () => {
  const towns = [
    { id: "matalom", name: "Matalom", shown: false },
    { id: "bato", name: "Bato", shown: false },
    { id: "hilongos", name: "Hilongos", shown: false },
  ];
  await render(withPlaces(places, <Home />, [], towns));
  await settle();
  expect(screen.queryByTestId("badges")).toBeNull();
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  await settle();
  expect(screen.getByTestId("areas-empty")).toHaveTextContent("No towns yet.");
});

test("search finds a shown town, but not a hidden one", async () => {
  const towns = [
    { id: "matalom", name: "Matalom", shown: true },
    { id: "tabango", name: "Tabango", shown: true },
    { id: "bato", name: "Bato", shown: false },
  ];
  await render(withPlaces(places, <Home />, [], towns));
  await settle();
  await type("taba");
  await settle();
  expect(screen.getAllByTestId("search-row").map((r) => r.props.accessibilityLabel)).toContain("Tabango");
  await type("bato");
  await settle();
  expect(screen.queryAllByTestId("search-row").map((r) => r.props.accessibilityLabel)).not.toContain("Bato");
});

test("everything lines up on one side margin", async () => {
  await home();
  expect(styleOf("badges-wrap").left).toBe(20);
  expect(styleOf("icons-wrap").right).toBe(20);
  expect(styleOf("home-search").paddingHorizontal).toBe(20);
  expect(styleOf("events-wrap")).toMatchObject({ left: 20, right: 20 });
  expect(styleOf("carousel-label").left).toBe(20);
});

test("small labels say what each section is", async () => {
  await home();
  expect(screen.getByText("What's on")).toBeTruthy();
  expect(screen.getByText("Places to see")).toBeTruthy();
});

test("the greeting and bar sit a little lower than the icons row, with room to breathe", async () => {
  await home();
  // no safe-area inset in tests: icons row at 16 (28 tall), then 44 of space, the greeting
  // (46), 20 more, and the bar
  expect(styleOf("home-search").top).toBe(16 + 28 + 44 + 46 + 20);
});

test("Show Areas leaves the search bar where it is, and the cards rise below it", async () => {
  await home();
  await act(async () => fireEvent.press(screen.getByLabelText("Show areas")));
  await settle();
  expect(shiftOf("home-search")).toBe(0);
  expect(styleOf("areas-panel").top).toBeGreaterThanOrEqual(styleOf("home-search").top + 50);
});

test("one badge per town in the top-left corner, out of the way while searching", async () => {
  await home();
  for (const a of ["matalom", "bato", "hilongos"]) expect(screen.getByTestId(`badge-${a}`)).toBeTruthy();
  expect(screen.getByTestId("badges-wrap").props.importantForAccessibility).toBe("auto");
  await type("r");
  await settle();
  expect(screen.getByTestId("badges-wrap", { includeHiddenElements: true }).props.importantForAccessibility).toBe(
    "no-hide-descendants",
  );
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
