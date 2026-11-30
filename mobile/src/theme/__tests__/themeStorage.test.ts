import { loadThemeMode, saveThemeMode } from "../themeStorage";

// Stand-in for the on-device key-value store, so each test can decide what it returns or throws.
const mockGet = jest.fn();
const mockSet = jest.fn();
jest.mock("expo-sqlite/kv-store", () => ({
  __esModule: true,
  default: {
    getItemSync: (...args: unknown[]) => mockGet(...args),
    setItemSync: (...args: unknown[]) => mockSet(...args),
  },
}));

beforeEach(() => {
  mockGet.mockReset();
  mockSet.mockReset();
});

describe("loadThemeMode", () => {
  it("returns the saved mode", () => {
    mockGet.mockReturnValue("dark");
    expect(loadThemeMode()).toBe("dark");
  });

  it("reads the theme-mode key", () => {
    loadThemeMode();
    expect(mockGet).toHaveBeenCalledWith("theme-mode");
  });

  it("falls back to system when nothing is saved", () => {
    mockGet.mockReturnValue(null);
    expect(loadThemeMode()).toBe("system");
  });

  it("falls back to system for an unknown value", () => {
    mockGet.mockReturnValue("purple");
    expect(loadThemeMode()).toBe("system");
  });

  it("falls back to system when reading throws", () => {
    mockGet.mockImplementation(() => {
      throw new Error("no native module");
    });
    expect(loadThemeMode()).toBe("system");
  });
});

describe("saveThemeMode", () => {
  it("saves under theme-mode", () => {
    saveThemeMode("light");
    expect(mockSet).toHaveBeenCalledWith("theme-mode", "light");
  });

  it("does not throw when saving fails", () => {
    mockSet.mockImplementation(() => {
      throw new Error("disk full");
    });
    expect(() => saveThemeMode("dark")).not.toThrow();
  });
});
