import { useEffect, useState } from "react";
import * as Location from "expo-location";

export type MyLocation = {
  position: [number, number] | null;
  lastKnown: [number, number] | null;
  accuracyM: number | null;
  lastFixAt: number | null;
};
const NOTHING: MyLocation = { position: null, lastKnown: null, accuracyM: null, lastFixAt: null };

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
      Location.getLastKnownPositionAsync()
        .then((l) => {
          if (!cancelled && l) setMe((m) => ({ ...m, lastKnown: [l.coords.longitude, l.coords.latitude] }));
        })
        .catch(() => {});
      const s = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 0 }, (l) => {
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
