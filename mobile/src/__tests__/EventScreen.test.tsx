import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import EventScreen from "../../app/event/[id]";
import { places } from "../data/mock";
import { withPlaces } from "../../test/withPlaces";
import type { Event } from "../../../shared/events";

let mockId = "bato-fiesta";
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: mockId }),
  useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn(), canGoBack: () => true }),
  useFocusEffect: (cb: () => void) => require("react").useEffect(cb, []),
}));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

const bato2 = places.find((p) => p.id === "bato-2")!;
const bato3 = places.find((p) => p.id === "bato-3")!;

const fiesta: Event = {
  id: "bato-fiesta",
  areaId: "bato",
  title: "Bato Town Fiesta",
  images: ["https://img/fiesta-1", "https://img/fiesta-2"],
  start: "2026-12-08",
  end: "2026-12-21",
  details: "Two weeks of street dancing and a night market.",
  activities: [
    { title: "Street Dancing", date: "2026-12-12", time: "15:00", venue: "Plaza" },
    { title: "Fluvial Parade", date: "2026-12-12", time: "08:00", endTime: "11:00", venue: "Port", featured: true },
    { title: "Night Market", date: "2026-12-12", time: "18:00", endTime: "02:00", venue: "Town Plaza" },
    { title: "Closing Mass", date: "2026-12-20", time: "17:00", venue: "Church" },
  ],
  partnerPlaceIds: ["bato-2", "gone-place", "bato-3"],
  sponsors: ["Sponsor A", "Sponsor B"],
};
const minimal: Event = {
  id: "plain",
  areaId: "bato",
  title: "Plain Event",
  images: [],
  start: "2026-12-12",
  end: "2026-12-12",
  details: "",
  activities: [],
  partnerPlaceIds: [],
  sponsors: [],
};

const SECTIONS = ["Event details", "Schedule", /^Activities/, "Partnerships", "Sponsors"];

async function show(id: string, events: Event[], at = new Date(2026, 11, 12, 12, 0)) {
  mockId = id;
  jest.setSystemTime(at);
  await render(withPlaces(places, <EventScreen />, events));
  await act(async () => {});
}

beforeEach(() => {
  jest.useFakeTimers();
  mockPush.mockClear();
  mockBack.mockClear();
});
afterEach(() => jest.useRealTimers());

it("shows the title, town and dates, and every section that has something in it", async () => {
  await show("bato-fiesta", [fiesta]);
  expect(screen.getByText("Bato Town Fiesta")).toBeTruthy();
  expect(screen.getByText("Bato · Dec 8 – Dec 21")).toBeTruthy();
  for (const label of SECTIONS) expect(screen.getByText(label)).toBeTruthy();
  expect(screen.getByText("Two weeks of street dancing and a night market.")).toBeTruthy();
  expect(screen.getByText("Sponsor A")).toBeTruthy();
  expect(screen.queryByTestId("event-header-plain")).toBeNull();
});

it("an event with only a title and dates hides every section and still has a header", async () => {
  await show("plain", [minimal]);
  expect(screen.getByText("Plain Event")).toBeTruthy();
  expect(screen.getByTestId("event-header-plain")).toBeTruthy();
  for (const label of SECTIONS) expect(screen.queryByText(label)).toBeNull();
});

it("partners skip places that were deleted, and open the place page", async () => {
  await show("bato-fiesta", [fiesta]);
  expect(screen.getByText(bato2.name)).toBeTruthy();
  expect(screen.getByText(bato3.name)).toBeTruthy();
  expect(screen.getAllByTestId("partner-card")).toHaveLength(2);
  await act(async () => fireEvent.press(screen.getByText(bato2.name)));
  await act(async () => void jest.advanceTimersByTime(1000));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/place/bato-2"));
});

it("with every partner deleted, there is no Partnerships section", async () => {
  await show("bato-fiesta", [{ ...fiesta, partnerPlaceIds: ["gone-1", "gone-2"] }]);
  expect(screen.queryByText("Partnerships")).toBeNull();
});

it("the schedule opens on today; the main activity is the featured one, the rest follow by time", async () => {
  await show("bato-fiesta", [fiesta]);
  expect(screen.getByText("Activities · Dec 12")).toBeTruthy();
  const main = screen.getByTestId("activity-main");
  expect(within(main).getByText("Fluvial Parade")).toBeTruthy();
  expect(within(main).getByText("8:00 AM – 11:00 AM · Port")).toBeTruthy();
  const rest = screen.getAllByTestId("activity-card").map((c) => within(c).getByTestId("activity-title").props.children);
  expect(rest).toEqual(["Street Dancing", "Night Market"]);
});

it("tapping a day shows that day's activities, or says nothing is scheduled", async () => {
  await show("bato-fiesta", [fiesta]);
  await act(async () => fireEvent.press(screen.getByTestId("day-2026-12-20")));
  expect(screen.getByText("Activities · Dec 20")).toBeTruthy();
  expect(within(screen.getByTestId("activity-main")).getByText("Closing Mass")).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId("day-2026-12-15")));
  expect(screen.getByText("Nothing scheduled this day.")).toBeTruthy();
  // Days outside the event can't be picked.
  expect(screen.queryByTestId("day-2026-12-22")).toBeNull();
});

it("NOW marks what's on right now and clears itself an hour after an activity with no end", async () => {
  await show("bato-fiesta", [fiesta], new Date(2026, 11, 12, 15, 30));
  const now = screen.getByTestId("activity-now");
  expect(screen.getAllByTestId("activity-now")).toHaveLength(1);
  // The tag sits on Street Dancing's card.
  const card = screen.getAllByTestId("activity-card").find((c) => within(c).queryByTestId("activity-now"));
  expect(within(card!).getByText("Street Dancing")).toBeTruthy();
  expect(now).toBeTruthy();
  await act(async () => void jest.advanceTimersByTime(61 * 60_000));
  expect(screen.queryByTestId("activity-now")).toBeNull();
});

it("an event that has ended says so and stays readable", async () => {
  await show("bato-fiesta", [fiesta], new Date(2027, 0, 5, 12, 0));
  expect(screen.getByText("This event has ended")).toBeTruthy();
  // Its schedule opens on the last day.
  expect(screen.getByText("Activities · Dec 21")).toBeTruthy();
  expect(screen.getByText("Two weeks of street dancing and a night market.")).toBeTruthy();
});

it("an unknown event says it's gone and offers a way back", async () => {
  await show("nope", [fiesta]);
  expect(screen.getByText("This event is no longer on E-Laag.")).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByText("BACK")));
  expect(mockBack).toHaveBeenCalled();
});

it("at 01:00 last night's past-midnight activity is shown with NOW; by 03:00 it's gone", async () => {
  await show("bato-fiesta", [fiesta], new Date(2026, 11, 13, 1, 0));
  expect(screen.getByText("Activities · Dec 12")).toBeTruthy();
  const card = screen.getAllByTestId("activity-card").find((c) => within(c).queryByTestId("activity-now"));
  expect(within(card!).getByText("Night Market")).toBeTruthy();
  await act(async () => void jest.advanceTimersByTime(2 * 60 * 60_000));
  expect(screen.queryByTestId("activity-now")).toBeNull();
});

it("on the last night, the event isn't called ended while its last activity still runs", async () => {
  const lastNight = { ...fiesta, end: "2026-12-12", activities: fiesta.activities.filter((a) => a.date <= "2026-12-12") };
  await show("bato-fiesta", [lastNight], new Date(2026, 11, 13, 1, 0));
  expect(screen.queryByText("This event has ended")).toBeNull();
  expect(screen.getByTestId("activity-now")).toBeTruthy();
});

// ---- the header: a live slideshow that scrolls up only partly, then stays pinned ----
it("the header scrolls up only partly, then stays pinned, and never leaves a gap above it", () => {
  const { Animated } = require("react-native");
  const { EVENT_HEADER, headerShift } = require("../../app/event/[id]");
  expect(EVENT_HEADER).toEqual({ full: 0.46, pinned: 0.34 });
  const h = 1000;
  const most = (EVENT_HEADER.full - EVENT_HEADER.pinned) * h; // 120
  const y = new Animated.Value(0);
  const shift = headerShift(y, h);
  const at = (v: number) => (y.setValue(v), shift.__getValue() as number);
  expect(at(0)).toBeCloseTo(0);
  expect(at(most / 2)).toBeCloseTo(-most / 2);
  expect(at(most * 5)).toBeCloseTo(-most); // far down the page: pinned, not gone
  expect(at(-80)).toBeCloseTo(0); // an overscroll at the top: no gap
});

it("the title sits on the left of the header", async () => {
  const { StyleSheet } = require("react-native");
  await show("bato-fiesta", [fiesta]);
  expect(StyleSheet.flatten(screen.getByText("Bato Town Fiesta").props.style).textAlign).not.toBe("center");
});

it("the header's photos play as a slideshow, starting from the cover", async () => {
  const { useFakeTiming } = require("../../test/fakeTiming");
  const { KEN_BURNS } = require("../components/KenBurns");
  useFakeTiming();
  await show("bato-fiesta", [fiesta]);
  const photo = () => JSON.stringify(screen.getAllByTestId("kb-photo-base")[0].props.source);
  expect(photo()).toContain("fiesta-1");
  await act(async () => void jest.advanceTimersByTime(5000 + KEN_BURNS.fadeMs));
  expect(photo()).toContain("fiesta-2");
  jest.restoreAllMocks();
});
