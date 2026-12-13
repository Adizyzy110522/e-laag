import type { ReactNode } from "react";
import { PlacesProvider } from "../src/data/places";
import type { Place } from "../src/data/mock";
import type { Event } from "../../shared/events";
import { ORIGINAL_TOWNS, type Town } from "../../shared/towns";

// Wraps a screen in a places provider that already holds `list`, `events` and `towns` (as if
// the phone had saved them) and whose backend reports nothing newer, so tests can show any content.
// With no `towns`, the content has the three first towns, all shown.
export function withPlaces(list: Place[], ui: ReactNode, events: Event[] = [], towns: Town[] = ORIGINAL_TOWNS) {
  const content = { version: 1, places: list, events, towns };
  const saved = JSON.stringify(content);
  return (
    <PlacesProvider
      store={{ getItemSync: () => saved, setItemSync: () => {} }}
      fetchers={{ fetchVersion: async () => ({ version: 1, devOnline: null }), fetchContent: async () => content }}
    >
      {ui}
    </PlacesProvider>
  );
}
