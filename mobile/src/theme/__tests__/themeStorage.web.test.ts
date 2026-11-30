import { loadThemeMode, saveThemeMode } from "../themeStorage.web";

// The web build keeps the choice in the browser's localStorage instead of SQLite.
const mockGet = jest.fn();
const mockSet = jest.fn();

beforeEach(() => {
  mockGet.mockReset();
  mockSet.mockReset();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: mockGet, setItem: mockSet },
  });
});

it("returns the saved mode", () => {
  mockGet.mockReturnValue("dark");
  expect(loadThemeMode()).toBe("dark");
  expect(mockGet).toHaveBeenCalledWith("theme-mode");
});

it("falls back to system for an unknown value", () => {
  mockGet.mockReturnValue("purple");
  expect(loadThemeMode()).toBe("system");
});

it("falls back to system when localStorage is unavailable", () => {
  mockGet.mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(loadThemeMode()).toBe("system");
});

it("saves under theme-mode", () => {
  saveThemeMode("light");
  expect(mockSet).toHaveBeenCalledWith("theme-mode", "light");
});

it("does not throw when saving fails", () => {
  mockSet.mockImplementation(() => {
    throw new Error("quota");
  });
  expect(() => saveThemeMode("dark")).not.toThrow();
});
