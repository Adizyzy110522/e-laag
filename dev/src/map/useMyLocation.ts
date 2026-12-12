import { useEffect, useState } from "react";
import * as Location from "expo-location";

export type MyLocation = {
  position: [number, number] | null;
  lastKnown: [number, number] | null;
  accuracyM: number | null;
  lastFixAt: number | null;
};
const NOTHING: MyLocation = { position: null, lastKnown: null, accuracyM: null, lastFixAt: null };

// The same as E-Laag: the most precise GPS mode, and a fix every second even when standing
// still (so the glow's signal colour stays honest).
const WATCH_OPTIONS = {
  accuracy: Location.Accuracy.BestForNavigation,
  timeInterval: 1000,
  distanceInterval: 0,
};

// Where the phone is, for the "me" dot only: it's never saved or sent, and never used for the
// pin. Asks for permission once while `active`; if refused (or anything goes wrong), there's
// simply no dot. Stops watching as soon as the map goes away.
export function useMyLocation(active: boolean): MyLocation {
  const [me, setMe] = useState<MyLocation>(NOTHING);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let sub: Location.LocationSubscription | null = null;
    (async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (cancelled || perm.status !== "granted") return;
      // Wi-Fi and cell location off (Android's "improve accuracy"): ask once, as E-Laag does.
      // Saying no is fine; GPS still works.
      Location.getProviderStatusAsync()
        .then((p) => {
          if (!cancelled && p.networkAvailable === false) Location.enableNetworkProviderAsync().catch(() => {});
        })
        .catch(() => {});
      Location.getLastKnownPositionAsync()
        .then((l) => {
          if (!cancelled && l) setMe((m) => ({ ...m, lastKnown: [l.coords.longitude, l.coords.latitude] }));
        })
        .catch(() => {});
      const s = await Location.watchPositionAsync(WATCH_OPTIONS, (l) => {
        if (cancelled) return;
        setMe((m) => ({
          ...m,
          position: [l.coords.longitude, l.coords.latitude],
          accuracyM: l.coords.accuracy ?? null,
          lastFixAt: l.timestamp ?? Date.now(),
        }));
      });
      if (cancelled) s.remove();
      else sub = s;
    })().catch(() => {});
    return () => {
      cancelled = true;
      sub?.remove();
      setMe(NOTHING);
    };
  }, [active]);

  return me;
}
