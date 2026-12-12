import { act, fireEvent, render, screen } from "@testing-library/react-native";
import AreaScreen from "../../app/area/[id]";
import { places } from "../data/mock";
import { withPlaces } from "../../test/withPlaces";
import type { Event } from "../../../shared/events";

let mockId = "bato";
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: mockId }),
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
const sinulog = ev({ id: "bato-sinulog", title: "Bato Sinulog", start: "2027-01-05", end: "2027-01-14" });
const ended = ev({ id: "old", title: "Old Fair", start: "2026-11-01", end: "2026-11-02" });
const matalom = ev({ id: "matalom-fest", areaId: "matalom", title: "Matalom Fest" });
const batoPlaces = places.filter((p) => p.areaId === "bato");

async function show(events: Event[], id = "bato") {
  mockId = id;
  await render(withPlaces(places, <AreaScreen />, events));
  await act(async () => {});
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 12, 12)); // Dec 12, 2026
  mockPush.mockClear();
});
afterEach(() => jest.useRealTimers());

it("lists the town's events above its places, in two sections", async () => {
  await show([sinulog, ended, matalom, fiesta]);
  expect(screen.getByText("Events")).toBeTruthy();
  expect(screen.getByText("Places")).toBeTruthy();
  const titles = screen.getAllByTestId("area-event").map((c) => c.props.accessibilityLabel);
  expect(titles).toEqual(["Bato Town Fiesta, On now · Until Dec 14", "Bato Sinulog, Coming up · Jan 5 – Jan 14"]);
  expect(screen.getByText(batoPlaces[0].name)).toBeTruthy();
});

it("tapping an event opens its page", async () => {
  await show([sinulog]);
  await act(async () => fireEvent.press(screen.getByTestId("area-event")));
  await act(async () => void jest.advanceTimersByTime(1000)); // the page's exit fade
  expect(mockPush).toHaveBeenCalledWith("/event/bato-sinulog");
});

it("search filters events too, and hides the Events section when none match", async () => {
  await show([sinulog, fiesta]);
  await act(async () => fireEvent.changeText(screen.getByPlaceholderText(/search/i), "sinulog"));
  expect(screen.getAllByTestId("area-event")).toHaveLength(1);
  await act(async () => fireEvent.changeText(screen.getByPlaceholderText(/search/i), batoPlaces[0].name));
  expect(screen.queryByTestId("area-event")).toBeNull();
  expect(screen.queryByText("Events")).toBeNull();
  expect(screen.getByText(batoPlaces[0].name)).toBeTruthy();
});

it("a town with no events looks as before: no section headings", async () => {
  await show([matalom, ended]);
  expect(screen.queryByText("Events")).toBeNull();
  expect(screen.queryByText("Places")).toBeNull();
  expect(screen.getByText(batoPlaces[0].name)).toBeTruthy();
});

it("an event without photos shows the calendar tile", async () => {
  await show([sinulog]);
  expect(screen.getByTestId("area-event-fallback")).toBeTruthy();
});
