const mockData = new Map<string, string>();
jest.mock("expo-sqlite/kv-store", () => ({
  __esModule: true,
  default: {
    getItemSync: (k: string) => mockData.get(k) ?? null,
    setItemSync: (k: string, v: string) => void mockData.set(k, v),
  },
}));

import { loadDownloadSettings, saveDownloadSettings } from "../downloadSettings";

beforeEach(() => mockData.clear());

it("starts with automatic downloads on, Wi-Fi only", () => {
  expect(loadDownloadSettings()).toEqual({ auto: true, network: "wifi" });
});

it("a broken saved copy falls back to the defaults", () => {
  mockData.set("elaag-downloads", "{bad");
  expect(loadDownloadSettings()).toEqual({ auto: true, network: "wifi" });
});

it("keeps the good parts of a saved copy and fixes an unknown network", () => {
  mockData.set("elaag-downloads", JSON.stringify({ auto: false, network: "cable" }));
  expect(loadDownloadSettings()).toEqual({ auto: false, network: "wifi" });
});

it("saves and loads back", () => {
  saveDownloadSettings({ auto: false, network: "both" });
  expect(loadDownloadSettings()).toEqual({ auto: false, network: "both" });
});
