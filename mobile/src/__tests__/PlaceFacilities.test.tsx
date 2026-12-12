import { act, fireEvent, render, screen } from "@testing-library/react-native";
import PlaceScreen from "../../app/place/[id]";
import { places } from "../data/mock";
import { withPlaces } from "../../test/withPlaces";

// "Other facilities" is only for what the amenity icons can't say, so it hides when empty.
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "matalom-1" }),
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("../components/PlaceMapModal", () => ({ PlaceMapModal: () => null }));
jest.mock("../map/preload", () => ({ preloadMapData: jest.fn() }));
jest.mock("../map/useUserLocation", () => ({ warmUpLocation: jest.fn() }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function details(facilities: string[]) {
  const list = places.map((p) => (p.id === "matalom-1" ? { ...p, facilities } : p));
  await render(withPlaces(list, <PlaceScreen />));
  await act(async () => fireEvent.press(screen.getByText("Details")));
}

it("shows extra facilities under Other facilities", async () => {
  await details(["Boat rental"]);
  expect(screen.getByText(/other facilities/i)).toBeTruthy();
  expect(screen.getByText("Boat rental")).toBeTruthy();
});

it("hides the section when there's nothing extra", async () => {
  await details([]);
  expect(screen.queryByText(/facilities/i)).toBeNull();
});
