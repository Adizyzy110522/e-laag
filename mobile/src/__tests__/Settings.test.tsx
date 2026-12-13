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

// The Downloads section reads everything from the Updates layer; this stand-in records taps.
let mockUpdates = {
  settings: { auto: true, network: "wifi" as "wifi" | "mobile" | "both" },
  setAuto: jest.fn(),
  setNetwork: jest.fn(),
  downloadAll: jest.fn(async () => {}),
  status: "",
  busy: false,
  icon: "hidden",
  progress: 0,
  tapIcon: jest.fn(),
};
jest.mock("../data/updates", () => ({ useUpdates: () => mockUpdates }));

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

it("shows the DOWNLOADS label, the automatic switch, the three network choices and the button", () => {
  expect(screen.getByText("DOWNLOADS")).toBeTruthy();
  expect(screen.getByRole("switch", { name: "Automatic downloads" })).toBeTruthy();
  ["Wi-Fi only", "Mobile data", "Both"].forEach((l) => expect(screen.getByText(l)).toBeTruthy());
  expect(screen.getByText("DOWNLOAD FOR OFFLINE")).toBeTruthy();
});

it("the switch shows the saved choice and turns automatic downloads off", async () => {
  const sw = screen.getByRole("switch", { name: "Automatic downloads" });
  expect(sw.props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(sw);
  expect(mockUpdates.setAuto).toHaveBeenCalledWith(false);
});

it("tapping Both calls setNetwork('both')", async () => {
  await fireEvent.press(screen.getByText("Both"));
  expect(mockUpdates.setNetwork).toHaveBeenCalledWith("both");
});

it("the button calls downloadAll", async () => {
  await fireEvent.press(screen.getByText("DOWNLOAD FOR OFFLINE"));
  expect(mockUpdates.downloadAll).toHaveBeenCalled();
});

it("shows the status line from the Updates layer", async () => {
  mockUpdates = { ...mockUpdates, status: "Saving photos 3/9…" };
  await render(
    <ThemeProvider>
      <Settings />
    </ThemeProvider>,
  );
  expect(screen.getByText("Saving photos 3/9…")).toBeTruthy();
});
