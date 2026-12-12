import type { ReactNode } from "react";
import { PlacesProvider } from "../src/data/places";
import type { Place } from "../src/data/mock";

// Wraps a screen in a places provider that already holds `list` (as if the phone had saved it)
// and whose backend reports nothing newer, so tests can show any set of places.
export function withPlaces(list: Place[], ui: ReactNode) {
  const saved = JSON.stringify({ version: 1, places: list });
  return (
    <PlacesProvider
      store={{ getItemSync: () => saved, setItemSync: () => {} }}
      fetchers={{ fetchVersion: async () => 1, fetchPlaces: async () => ({ version: 1, places: list }) }}
    >
      {ui}
    </PlacesProvider>
  );
}
