import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import type { Stats } from "../../shared/stats";
import { useSession } from "./session";

const EVERY_MS = 60_000;

// The backend's stats for the screen in view: loaded when it comes into view, then once a
// minute until it leaves. A load that fails clears the numbers, so a dropped connection shows
// dashes instead of an error, and never an old LIVE count passed off as now.
export function useStats(): { stats: Stats | null; refresh(): Promise<void> } {
  const { api } = useSession();
  const [stats, setStats] = useState<Stats | null>(null);

  const refresh = useCallback(async () => {
    try {
      setStats(await api.getStats());
    } catch {
      setStats(null);
    }
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      const timer = setInterval(() => void refresh(), EVERY_MS);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  return { stats, refresh };
}
