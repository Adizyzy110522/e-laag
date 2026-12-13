import { isInstallId } from "../../../../shared/stats";

// An in-memory stand-in for the phone's key-value store, which a test can break.
const mockData = new Map<string, string>();
const mockStore = { broken: false, saves: 0 };
jest.mock("expo-sqlite/kv-store", () => ({
  __esModule: true,
  default: {
    getItemSync: (k: string) => {
      if (mockStore.broken) throw new Error("no storage");
      return mockData.get(k) ?? null;
    },
    setItemSync: (k: string, v: string) => {
      if (mockStore.broken) throw new Error("no storage");
      mockStore.saves++;
      mockData.set(k, v);
    },
  },
}));

// Each test gets a fresh copy of the module, so nothing it remembered carries over.
const load = (): typeof import("../installId") => {
  let mod!: typeof import("../installId");
  jest.isolateModules(() => {
    mod = require("../installId");
  });
  return mod;
};

beforeEach(() => {
  mockData.clear();
  mockStore.broken = false;
  mockStore.saves = 0;
});

it("makes random IDs in the right shape, all different", () => {
  const { newInstallId } = load();
  const ids = Array.from({ length: 50 }, () => newInstallId());
  expect(ids.every(isInstallId)).toBe(true);
  expect(new Set(ids).size).toBe(50);
});

it("keeps one ID for the phone, saved once", () => {
  const { getInstallId } = load();
  const first = getInstallId();
  expect(isInstallId(first)).toBe(true);
  expect(getInstallId()).toBe(first);
  expect(mockData.get("elaag-install-id")).toBe(first);
  expect(mockStore.saves).toBe(1);
  // The next time the app opens it reads the same ID back.
  expect(load().getInstallId()).toBe(first);
});

it("replaces a saved value that isn't a valid ID", () => {
  mockData.set("elaag-install-id", "not-an-id");
  const id = load().getInstallId();
  expect(isInstallId(id)).toBe(true);
  expect(mockData.get("elaag-install-id")).toBe(id);
});

it("still gives one steady ID when the store doesn't work", () => {
  mockStore.broken = true;
  const { getInstallId } = load();
  const id = getInstallId();
  expect(isInstallId(id)).toBe(true);
  expect(getInstallId()).toBe(id);
});
