import { ORIGINAL_TOWNS } from "../../../shared/towns";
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
}

// A session that's good for another day.
export const signedIn = () =>
  memoryStore.set("elaag-dev-session", JSON.stringify({ token: "tkn", expiresAt: Date.now() + 86_400_000 }));

export const renderApp = (ui: ReactElement) =>
  render(
    <ThemeProvider>
      <SessionProvider>{ui}</SessionProvider>
    </ThemeProvider>,
  );
