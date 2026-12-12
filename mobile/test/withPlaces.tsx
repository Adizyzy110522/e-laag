import type { ReactNode } from "react";
import { PlacesProvider } from "../src/data/places";
import type { Place } from "../src/data/mock";
import type { Event } from "../../shared/events";

// Wraps a screen in a places provider that already holds `list` and `events` (as if the phone
// had saved them) and whose backend reports nothing newer, so tests can show any content.
export function withPlaces(list: Place[], ui: ReactNode, events: Event[] = []) {
  const content = { version: 1, places: list, events };
  const saved = JSON.stringify(content);
  return (
    <PlacesProvider
      store={{ getItemSync: () => saved, setItemSync: () => {} }}
      fetchers={{ fetchVersion: async () => 1, fetchContent: async () => content }}
    >
      {ui}
    </PlacesProvider>
  );
}
