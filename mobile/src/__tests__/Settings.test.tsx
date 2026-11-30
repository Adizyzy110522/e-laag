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
