import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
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
