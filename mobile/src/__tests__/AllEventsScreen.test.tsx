import { act, fireEvent, render, screen } from "@testing-library/react-native";
import AllEventsScreen from "../../app/events";
import { places } from "../data/mock";
import { withPlaces } from "../../test/withPlaces";
import type { Event } from "../../../shared/events";

let mockFirst: string | undefined = undefined;
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => (mockFirst ? { first: mockFirst } : {}),
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  useNavigation: () => ({ addListener: () => () => {}, dispatch: jest.fn() }),
  useFocusEffect: (cb: () => void) => require("react").useEffect(cb, []),
}));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

const ev = (over: Partial<Event>): Event => ({
  id: "e",
  areaId: "bato",
  title: "T",
  images: [],
  start: "2026-12-10",
  end: "2026-12-14",
  details: "",
  activities: [],
  partnerPlaceIds: [],
  sponsors: [],
  ...over,
});
const fiesta = ev({ id: "bato-fiesta", title: "Bato Town Fiesta" });
const cleanup = ev({ id: "matalom-cleanup", areaId: "matalom", title: "Beach Cleanup", start: "2026-12-12", end: "2026-12-12" });
const sinulog = ev({ id: "bato-sinulog", title: "Bato Sinulog", start: "2027-01-05", end: "2027-01-14" });
const fair = ev({ id: "hilongos-fair", areaId: "hilongos", title: "Hilongos Fair", start: "2026-12-26", end: "2026-12-28" });
const ended = ev({ id: "old", title: "Old Fair", start: "2026-11-01", end: "2026-11-02" });
const all = [sinulog, ended, fiesta, fair, cleanup];

async function show(events: Event[], first?: string) {
  mockFirst = first;
  await render(withPlaces(places, <AllEventsScreen />, events));
  await act(async () => {});
}
const cards = () => screen.queryAllByTestId("area-event").map((c) => c.props.accessibilityLabel as string);
const search = (text: string) => act(async () => fireEvent.changeText(screen.getByPlaceholderText(/search/i), text));

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 12, 12)); // Dec 12, 2026
  mockPush.mockClear();
});
afterEach(() => jest.useRealTimers());

it("pins the tapped event first, then On now and Coming up, with the town on each card", async () => {
  await show(all, "bato-sinulog");
  expect(screen.getByText("All events")).toBeTruthy();
  expect(cards()).toEqual([
    "Bato Sinulog, Bato · Coming up · Jan 5 – Jan 14",
    "Bato Town Fiesta, Bato · On now · Until Dec 14",
    "Beach Cleanup, Matalom · On now · Ends today",
    "Hilongos Fair, Hilongos · Coming up · Dec 26 – Dec 28",
  ]);
  expect(screen.getByText("On now")).toBeTruthy();
  expect(screen.getByText("Coming up")).toBeTruthy();
});

it("with no pinned event (or a gone one), the list starts with On now", async () => {
  await show(all, "missing");
  expect(cards()[0]).toMatch(/^Bato Town Fiesta,/);
  expect(cards()).toHaveLength(4);
});

it("search matches the title or the town, the pinned card too, and hides empty groups", async () => {
  await show(all, "bato-sinulog");
  await search("matalom");
  expect(cards()).toEqual(["Beach Cleanup, Matalom · On now · Ends today"]);
  expect(screen.queryByText("Coming up")).toBeNull();
  await search("sinulog");
  expect(cards()).toEqual(["Bato Sinulog, Bato · Coming up · Jan 5 – Jan 14"]);
  expect(screen.queryByText("On now")).toBeNull();
  expect(screen.queryByText("Coming up")).toBeNull();
});

it("says so when there's nothing to list", async () => {
  await show([ended]);
  expect(screen.getByText("No events right now.")).toBeTruthy();
});

it("tapping a card opens that event after the page fades out", async () => {
  await show(all, "bato-sinulog");
  await act(async () => fireEvent.press(screen.getAllByTestId("area-event")[2]));
  await act(async () => void jest.advanceTimersByTime(1000));
  expect(mockPush).toHaveBeenCalledWith("/event/matalom-cleanup");
});
