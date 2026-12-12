import { act, fireEvent, render, screen } from "@testing-library/react-native";
import PlaceScreen from "../../app/place/[id]";
import { places } from "../data/mock";
import { withPlaces } from "../../test/withPlaces";

// The owner deleted "matalom-1" in Dev, but someone still has a link or a stale screen for it.
const mockBack = jest.fn();
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "matalom-1" }),
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: mockReplace, canGoBack: () => true }),
}));
jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("../components/PlaceMapModal", () => ({ PlaceMapModal: () => null }));
jest.mock("../map/preload", () => ({ preloadMapData: jest.fn() }));
jest.mock("../map/useUserLocation", () => ({ warmUpLocation: jest.fn() }));

const withoutIt = places.filter((p) => p.id !== "matalom-1");

it("says the place is gone and offers a way back", async () => {
  await render(withPlaces(withoutIt, <PlaceScreen />));
  await act(async () => {});
  expect(screen.getByText("This place is no longer on E-Laag.")).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByText("BACK")));
  expect(mockBack).toHaveBeenCalled();
});
