import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { PanResponder, type PanResponderGestureState, StyleSheet } from "react-native";
import PlaceScreen from "../../app/place/[id]";

// "matalom-1" is a sample place with 7 photos.
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "matalom-1" }),
  useRouter: () => ({ back: jest.fn(), push: mockPush, replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);
// The map and GPS are out of scope here; keep them from touching native code.
jest.mock("../components/PlaceMapModal", () => ({ PlaceMapModal: () => null }));
jest.mock("../map/preload", () => ({ preloadMapData: jest.fn() }));
jest.mock("../map/useUserLocation", () => ({ warmUpLocation: jest.fn() }));

beforeEach(async () => {
  jest.useFakeTimers();
  mockPush.mockClear();
  await render(<PlaceScreen />);
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

it("each photo is tappable", () => {
  for (let i = 0; i < 7; i++) expect(screen.getByTestId(`place-photo-${i}`)).toBeTruthy();
});

it("tapping a photo opens the viewer at that photo", async () => {
  await act(async () => fireEvent.press(screen.getByTestId("place-photo-3")));
  expect(screen.getByText("4 / 7")).toBeTruthy();
});

it("closing the viewer hides it", async () => {
  await act(async () => fireEvent.press(screen.getByTestId("place-photo-3")));
  await act(async () => fireEvent.press(screen.getByLabelText("Close gallery")));
  expect(screen.queryByText("4 / 7")).toBeNull();
});

const openDetails = () => act(async () => fireEvent.press(screen.getByText("Details")));

it("amenity icons are 18 px", async () => {
  await openDetails();
  const icons = screen.getAllByTestId(/^amenity-icon-/);
  expect(icons.length).toBeGreaterThan(0);
  icons.forEach((icon) => expect(StyleSheet.flatten(icon.props.style).fontSize).toBe(18));
});

it("the title and tabs stay outside the scrolling area", () => {
  const scroll = within(screen.getByTestId("place-scroll"));
  expect(scroll.getByTestId("place-photo-0")).toBeTruthy();
  expect(scroll.queryByText("Sample Resort 1")).toBeNull();
  expect(scroll.queryByText("Images")).toBeNull();
  expect(scroll.queryByText("Details")).toBeNull();
  expect(screen.getByText("Sample Resort 1")).toBeTruthy();
  expect(screen.getByText("Details")).toBeTruthy();
});

// The content's sideways-swipe handler (the PanResponder made by the Place screen).
type PanCfg = Parameters<typeof PanResponder.create>[0];
const swipe = async (create: jest.SpyInstance, dx: number, vx: number) => {
  const cfg = create.mock.calls.at(-1)![0] as PanCfg;
  const g = { dx, dy: 0, vx, vy: 0 } as PanResponderGestureState;
  await act(async () => {
    expect(cfg.onMoveShouldSetPanResponder!({} as never, g)).toBe(true);
    cfg.onPanResponderRelease!({} as never, g);
  });
};

it("swiping left shows Details, swiping right goes back to Images", async () => {
  const create = jest.spyOn(PanResponder, "create");
  await render(<PlaceScreen />);
  await swipe(create, -120, -0.8);
  expect(screen.getByText("Amenities")).toBeTruthy();
  expect(screen.queryByTestId("place-photo-0")).toBeNull();
  await swipe(create, 120, 0.8);
  expect(screen.getByTestId("place-photo-0")).toBeTruthy();
  create.mockRestore();
});

it("the report button opens Report on 'Place update' for this place", async () => {
  await act(async () => fireEvent.press(screen.getByLabelText("Report changes to this place")));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/report",
    params: { type: "place_update", placeId: "matalom-1" },
  });
});

it("switching tabs starts the new tab at the top (not where the other tab was scrolled to)", async () => {
  const before = screen.getByTestId("place-scroll");
  await act(async () => fireEvent.press(screen.getByText("Details")));
  // a fresh scroll area for the new tab, so it opens at the top
  expect(screen.getByTestId("place-scroll")).not.toBe(before);
});

it("the Air-conditioned label can wrap after its hyphen (not mid-word)", async () => {
  await act(async () => fireEvent.press(screen.getByText("Details")));
  expect(screen.getByText("Air-​conditioned")).toBeTruthy();
});

it("the back button has a screen-reader label", () => {
  expect(screen.getByLabelText("Go back")).toBeTruthy();
});

it("the whole area under the tabs takes swipes, not just the content", () => {
  const area = screen.getByTestId("place-swipe-area");
  expect(area.props.onMoveShouldSetResponder).toBeDefined();
  expect(within(area).getByTestId("place-scroll")).toBeTruthy();
});

it("the cover plays its photos as a zooming slideshow, moving on after 5 s", async () => {
  const { places } = require("../data/mock");
  const { KEN_BURNS } = require("../components/KenBurns");
  const imgs = places.find((p: { id: string }) => p.id === "matalom-1").images as string[];
  const cover = () => JSON.stringify(screen.getAllByTestId("kb-photo-base")[0].props.source);
  expect(cover()).toContain(imgs[0]);
  await act(async () => void jest.advanceTimersByTime(5000 + KEN_BURNS.fadeMs + 100));
  expect(cover()).toContain(imgs[1]);
});
