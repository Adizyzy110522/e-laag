import { ORIGINAL_TOWNS } from "../../../shared/towns";
import type { Stats } from "../../../shared/stats";
// Test helpers shared by the screen tests: an in-memory SecureStore, a fake API, and a
// render that wraps a screen in the real ThemeProvider and SessionProvider.
import type { ReactElement } from "react";
import { render } from "@testing-library/react-native";
import { ThemeProvider } from "../theme";
import { SessionProvider } from "../session";

import { fakeApi, memoryStore } from "./fakes";

export { fakeApi, memoryStore };

export function resetKit() {
  memoryStore.clear();
  for (const fn of Object.values(fakeApi)) fn.mockReset();
  // Screens that name or pick towns read the town list; the three first towns unless a test says otherwise.
  fakeApi.listTowns.mockResolvedValue({ version: 1, towns: ORIGINAL_TOWNS });
  // Home's corner reads the stats: a few people on, two buckets in storage.
  fakeApi.getStats.mockResolvedValue(sampleStats());
  // Home's Online/Offline switch: offline, and a flip saves as asked.
  fakeApi.getPresence.mockResolvedValue(false);
  fakeApi.setPresence.mockImplementation(async (online: boolean) => online);
}

// Stats as the backend would send them: 3 live, 128 installs, 1.2 GB of the 10 GB in use.
export const sampleStats = (over: Partial<Stats> = {}): Stats => ({
  live: 3,
  installs: 128,
  downloads: 0,
  storage: {
    limitBytes: 10_000_000_000,
    measuredAt: "2026-12-13T08:00:00Z",
    buckets: [
      { name: "e-laag-photos", bytes: 900_000_000, objects: 40 },
      { name: "cazmirecreates", bytes: 300_000_000, objects: 12 },
    ],
  },
  database: { bytes: 110_592, limitBytes: 500_000_000 },
  ...over,
});

// A session that's good for another day.
export const signedIn = () =>
  memoryStore.set("elaag-dev-session", JSON.stringify({ token: "tkn", expiresAt: Date.now() + 86_400_000 }));

export const renderApp = (ui: ReactElement) =>
  render(
    <ThemeProvider>
      <SessionProvider>{ui}</SessionProvider>
    </ThemeProvider>,
  );
