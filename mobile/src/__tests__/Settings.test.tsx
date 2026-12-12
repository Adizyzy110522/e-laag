import { act, fireEvent, render, screen } from "@testing-library/react-native";
import Settings from "../../app/settings";
import { darkTheme, ThemeProvider } from "../theme/brand";
import { saveThemeMode } from "../theme/themeStorage";

jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("../theme/themeStorage", () => ({
  loadThemeMode: jest.fn(() => "light"),
  saveThemeMode: jest.fn(),
}));

// The offline download: a refresh spy, and a photo saver the test steps through by hand.
const twoPlaces = [{ id: "a", images: ["1"] }, { id: "b", images: ["2"] }];
const oneEvent = [{ id: "e", images: ["3"], activities: [] }];
const someBadges = [
  { areaId: "bato", shown: true, logo: "L1" },
  { areaId: "matalom", shown: true },
  { areaId: "hilongos", shown: false, logo: "L2" },
];
const mockRefresh = jest.fn(async (_force?: boolean) => ({ version: 2, places: twoPlaces, events: oneEvent, badges: someBadges }));
let mockSaved: { places: unknown; events: unknown; logos: unknown } | null = null;
jest.mock("../data/places", () => ({
  usePlaces: () => ({ places: [], refresh: mockRefresh }),
}));
let mockStep: { progress: (d: number, t: number) => void; finish: (r: object) => void } | null = null;
jest.mock("../data/offline", () => ({
  saveAllPhotos: (places: unknown, _prefetch: unknown, progress: (d: number, t: number) => void, events: unknown, logos: unknown) => {
    mockSaved = { places, events, logos };
    return new Promise((finish) => (mockStep = { progress, finish }));
  },
}));

// Navigation spies; each test can say whether there's a screen to go back to.
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace, canGoBack: () => mockCanGoBack }),
}));

beforeEach(async () => {
  (saveThemeMode as jest.Mock).mockClear();
  mockBack.mockClear();
  mockReplace.mockClear();
  mockCanGoBack = true;
  await render(
    <ThemeProvider>
      <Settings />
    </ThemeProvider>,
  );
});

it("shows the APPEARANCE label and the three options", () => {
  expect(screen.getByText("APPEARANCE")).toBeTruthy();
  ["System", "Light", "Dark"].forEach((l) => expect(screen.getByText(l)).toBeTruthy());
});

it("tapping Dark saves dark", async () => {
  await act(async () => fireEvent.press(screen.getByText("Dark")));
  expect(saveThemeMode).toHaveBeenCalledWith("dark");
});

it("tapping Dark turns the screen background dark", async () => {
  await act(async () => fireEvent.press(screen.getByText("Dark")));
  expect(screen.getByTestId("settings-screen")).toHaveStyle({
    backgroundColor: darkTheme.background,
  });
});

it("still shows the offline download button", () => {
  expect(screen.getByText("DOWNLOAD FOR OFFLINE")).toBeTruthy();
});

it("the back button goes back", async () => {
  await act(async () => fireEvent.press(screen.getByLabelText("Go back")));
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(mockReplace).not.toHaveBeenCalled();
});

it("with nothing to go back to, the back button goes Home", async () => {
  mockCanGoBack = false;
  await act(async () => fireEvent.press(screen.getByLabelText("Go back")));
  expect(mockReplace).toHaveBeenCalledWith("/");
  expect(mockBack).not.toHaveBeenCalled();
});

it("still shows the Settings title", () => {
  expect(screen.getByText("Settings")).toBeTruthy();
});

it("downloading refreshes places, shows photo progress, then says it's ready", async () => {
  await act(async () => fireEvent.press(screen.getByText("DOWNLOAD FOR OFFLINE")));
  expect(mockRefresh).toHaveBeenCalledWith(true);
  // Only logos of badges that show are worth saving.
  expect(mockSaved).toEqual({ places: twoPlaces, events: oneEvent, logos: ["L1"] });
  await act(async () => mockStep!.progress(1, 2));
  expect(screen.getByText("Saving photos 1/2…")).toBeTruthy();
  await act(async () => mockStep!.finish({ saved: 2, failed: 0 }));
  expect(screen.getByText("Ready for offline")).toBeTruthy();
});

it("says how many photos couldn't be saved", async () => {
  await act(async () => fireEvent.press(screen.getByText("DOWNLOAD FOR OFFLINE")));
  await act(async () => mockStep!.finish({ saved: 1, failed: 1 }));
  expect(screen.getByText("1 photo couldn't be saved. Try again with a better connection.")).toBeTruthy();
});
