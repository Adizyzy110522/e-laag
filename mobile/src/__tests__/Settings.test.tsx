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

beforeEach(async () => {
  (saveThemeMode as jest.Mock).mockClear();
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
