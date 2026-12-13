import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { LIVE, realLineDeps, startLine } from "./liveLine";

// Whether the owner has Dev's switch on Online: true, false, or null while E-Laag doesn't know
// yet (no check has reached the backend since launch, or the backend is older than the switch).
// It's never saved: a status from yesterday would only mislead.
type PresenceValue = {
  devOnline: boolean | null;
  note(online: boolean | null): void;
  /** A screen that shows the status wants the live line; call the returned function when it leaves. */
  want(): () => void;
};

const PresenceContext = createContext<PresenceValue>({ devOnline: null, note: () => {}, want: () => () => {} });

type OpenLine = (onStatus: (online: boolean) => void) => () => void;
const realOpenLine: OpenLine = (onStatus) => startLine(onStatus, realLineDeps);

/**
 * Holds Dev's status for the whole app. The 5-minute check-in feeds it, and so does the live line,
 * which is open only while a screen that shows the status (Home, Report) is in view and the app is
 * in front. Home and Report share one line, and a short grace keeps it open between them.
 */
export function PresenceProvider({ children, openLine = realOpenLine }: { children: ReactNode; openLine?: OpenLine }) {
  const [devOnline, setDevOnline] = useState<boolean | null>(null);
  const wanted = useRef(0);
  const stop = useRef<(() => void) | null>(null);
  const grace = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inFront = useRef(AppState.currentState !== "background");
  const openLineRef = useRef(openLine);
  openLineRef.current = openLine;

  // True once the open line has said something: from then on it's the freshest word, and a
  // check-in that left before a flip can't overwrite it with an older answer.
  const lineSpoke = useRef(false);

  const close = useCallback(() => {
    clearTimeout(grace.current);
    stop.current?.();
    stop.current = null;
    lineSpoke.current = false;
  }, []);

  const openIfWanted = useCallback(() => {
    clearTimeout(grace.current);
    if (stop.current || wanted.current === 0 || !inFront.current) return;
    stop.current = openLineRef.current((online) => {
      lineSpoke.current = true;
      setDevOnline(online);
    });
  }, []);

  const note = useCallback((online: boolean | null) => {
    if (lineSpoke.current) return;
    setDevOnline(online);
  }, []);

  const want = useCallback(() => {
    wanted.current++;
    openIfWanted();
    let done = false;
    return () => {
      if (done) return;
      done = true;
      wanted.current--;
      if (wanted.current === 0) {
        clearTimeout(grace.current);
        grace.current = setTimeout(close, LIVE.graceMs);
      }
    };
  }, [openIfWanted, close]);

  // Close in the background (no one is looking); reopen on return if a screen still wants it.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      inFront.current = state === "active";
      if (inFront.current) openIfWanted();
      else close();
    });
    return () => {
      sub.remove();
      close();
    };
  }, [openIfWanted, close]);

  const value = useMemo(() => ({ devOnline, note, want }), [devOnline, note, want]);
  return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>;
}

/** Dev's status for the screens: true, false, or null when unknown (show nothing then). */
export const useDevOnline = (): boolean | null => useContext(PresenceContext).devOnline;

/** For whatever hears from the backend: records the latest status. */
export const usePresenceNote = (): ((online: boolean | null) => void) => useContext(PresenceContext).note;

/** Screens that show Dev's status call this: the live line stays open while they're in view. */
export function useLiveDevStatus(): void {
  const { want } = useContext(PresenceContext);
  useFocusEffect(useCallback(() => want(), [want]));
}
