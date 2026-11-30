import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { darkTheme, ThemeProvider, useThemeMode } from "../brand";
import { loadThemeMode, saveThemeMode } from "../themeStorage";

jest.mock("../themeStorage", () => ({
  loadThemeMode: jest.fn(() => "system"),
  saveThemeMode: jest.fn(),
}));

const mockLoad = loadThemeMode as jest.Mock;
const mockSave = saveThemeMode as jest.Mock;

// Shows what the provider hands out, plus a button that switches to dark.
function Probe() {
  const { mode, setMode, theme } = useThemeMode();
  return (
    <>
      <Text>{`mode:${mode}`}</Text>
      <Text>{`bg:${theme.background}`}</Text>
      <Pressable onPress={() => setMode("dark")}>
        <Text>go dark</Text>
      </Pressable>
    </>
  );
}

const renderProbe = () =>
  render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );

beforeEach(() => {
  mockLoad.mockReset().mockReturnValue("system");
  mockSave.mockReset();
});

it("first render uses the saved mode", async () => {
  mockLoad.mockReturnValue("dark");
  await renderProbe();
  expect(screen.getByText("mode:dark")).toBeTruthy();
  expect(screen.getByText(`bg:${darkTheme.background}`)).toBeTruthy();
});

it("reads storage only once", async () => {
  await renderProbe();
  await act(async () => fireEvent.press(screen.getByText("go dark")));
  expect(mockLoad).toHaveBeenCalledTimes(1);
});

it("changing the mode saves it", async () => {
  await renderProbe();
  await act(async () => fireEvent.press(screen.getByText("go dark")));
  expect(mockSave).toHaveBeenCalledWith("dark");
  expect(screen.getByText("mode:dark")).toBeTruthy();
});

it("mode still changes when saving throws", async () => {
  mockSave.mockImplementation(() => {
    throw new Error("x");
  });
  await renderProbe();
  await act(async () => fireEvent.press(screen.getByText("go dark")));
  expect(screen.getByText("mode:dark")).toBeTruthy();
});
