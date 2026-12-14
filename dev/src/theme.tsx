import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Dimensions, Easing, StyleSheet, useColorScheme, View } from "react-native";
import { darkTheme, easeBezier, lightTheme, motionTiming, type Theme } from "../../shared/theme";
import { capture, type Point, type ViewHandle } from "./capture";
import { ThemeReveal } from "./components/ThemeReveal";
import { readSetting, writeSetting } from "./phoneStore";

export { darkTheme, fonts, palette, radius, spacing, type } from "../../shared/theme";
export type { Theme } from "../../shared/theme";

// Same easing and timings as E-Laag.
export const motion = { ease: Easing.bezier(...easeBezier), ...motionTiming };

const KEY = "elaag-dev-theme";
const FADE_IN_MS = 300;
const FADE_OUT_MS = 350;

type Choice = "light" | "dark" | null; // null: follow the phone
// One reveal: the two pictures, where the circle starts, the look it's leaving, and whatever must
// stay live above the pictures while it runs (the switch's own copy).
type Reveal = { from: string; to: string | null; origin: Point; fromDark: boolean; onTop?: ReactNode };

// The saved day/night choice, or null when there isn't a sensible one.
function savedChoice(): Choice {
  try {
    const v = readSetting(KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

// Waits for the screen to draw twice, so a picture taken next shows the new colours.
const nextFrames = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

const ThemeContext = createContext<Theme>(lightTheme);
type Mode = { dark: boolean; setDark(dark: boolean, origin?: Point, onTop?: ReactNode): void; toggle(origin?: Point, onTop?: ReactNode): void };
const ModeContext = createContext<Mode>({ dark: false, setDark: () => {}, toggle: () => {} });

// How long to wait for the old picture to say it's on screen before changing colours anyway.
const COVER_WAIT_MS = 300;

// The Cazmire look. It follows the phone's light/dark setting until the owner picks day or night
// with the switch on Home; that choice is remembered.
//
// Switching takes a picture of the app and lays it over everything, swaps the colours underneath,
// takes a second picture, and grows a circle of the new look out from the switch (ThemeReveal).
// Nothing blanks out. If a picture can't be taken, it falls back to a quick dip: a layer in the new
// background fades in, the colours swap, and it fades out again.
export function ThemeProvider({ children }: { children: ReactNode }) {
  const phoneDark = useColorScheme() === "dark";
  const [shown, setShown] = useState<Choice>(savedChoice); // the colours on screen
  const [target, setTarget] = useState<Choice>(shown); // where the switch points
  const [fading, setFading] = useState<Theme | null>(null); // the dip layer's colour while it shows
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [size, setSize] = useState(() => {
    const { width, height } = Dimensions.get("window");
    return { width, height };
  });
  const fade = useRef(new Animated.Value(0)).current;
  const dipRun = useRef<Animated.CompositeAnimation | null>(null);
  const content = useRef<ViewHandle>(null);

  const isDark = (c: Choice) => (c === null ? phoneDark : c === "dark");
  // Kept in refs as well, so a reveal that's already running reads the latest values.
  const wantDark = useRef(isDark(target));
  const shownDark = useRef(isDark(shown));
  shownDark.current = isDark(shown);
  const busy = useRef(false);
  const alive = useRef(true);
  const covered = useRef<(() => void) | null>(null);
  // The last tap's origin and live copy, for a reveal that follows on after a quick second tap.
  const lastOrigin = useRef<Point | undefined>(undefined);
  const lastOnTop = useRef<ReactNode>(undefined);
  useEffect(() => {
    alive.current = true; // set again after Fast Refresh or StrictMode runs the cleanup
    return () => {
      alive.current = false;
      dipRun.current?.stop();
    };
  }, []);

  const show = useCallback((dark: boolean) => {
    shownDark.current = dark;
    setShown(dark ? "dark" : "light");
  }, []);

  // The second half of the dip: a sheet in the shown background fades away.
  const dipOut = useCallback(
    (then?: () => void) => {
      const fadeOut = Animated.timing(fade, { toValue: 0, duration: FADE_OUT_MS, easing: motion.ease, useNativeDriver: true });
      dipRun.current = fadeOut;
      fadeOut.start(({ finished }) => {
        if (!finished || !alive.current) return;
        setFading(null);
        then?.();
      });
    },
    [fade],
  );

  const dip = useCallback(
    (dark: boolean) => {
      setFading(dark ? darkTheme : lightTheme);
      dipRun.current?.stop();
      const fadeIn = Animated.timing(fade, { toValue: 1, duration: FADE_IN_MS, easing: motion.ease, useNativeDriver: true });
      dipRun.current = fadeIn;
      fadeIn.start(({ finished }) => {
        if (!finished || !alive.current) return;
        show(wantDark.current);
        dipOut();
      });
    },
    [fade, show, dipOut],
  );

  // One reveal towards whatever the switch points at now. When it ends, if the switch has moved
  // again in the meantime, another one follows.
  const run = useCallback(
    async (origin?: Point, onTop?: ReactNode) => {
      busy.current = true;
      const { width } = Dimensions.get("window");
      const from = origin ?? { x: width - 40, y: 60 }; // the top-right corner, where the switch lives
      let before: string;
      try {
        before = await capture(content);
      } catch {
        busy.current = false;
        // Read the switch now: it may have moved while the picture was being taken.
        if (alive.current && wantDark.current !== shownDark.current) dip(wantDark.current);
        return;
      }
      if (!alive.current) return void (busy.current = false);
      // Lay the old picture over and wait until it's really drawn before touching the colours.
      await new Promise<void>((ready) => {
        const timer = setTimeout(ready, COVER_WAIT_MS);
        covered.current = () => {
          clearTimeout(timer);
          ready();
        };
        setReveal({ from: before, to: null, origin: from, fromDark: shownDark.current, onTop });
      });
      covered.current = null;
      if (!alive.current) return void (busy.current = false);
      show(wantDark.current);
      await nextFrames();
      if (!alive.current) return void (busy.current = false);
      try {
        const after = await capture(content);
        if (!alive.current) return void (busy.current = false);
        setReveal((r) => (r ? { ...r, to: after } : r));
      } catch {
        if (!alive.current) return void (busy.current = false);
        // No second picture: cover with a sheet in the new background, drop the old picture, and
        // fade the sheet away, so it never cuts.
        fade.setValue(1);
        setFading(shownDark.current ? darkTheme : lightTheme);
        setReveal(null);
        dipRun.current?.stop();
        dipOut(finish);
      }
    },
    [dip, dipOut, fade, show], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const finish = useCallback(() => {
    busy.current = false;
    if (alive.current && wantDark.current !== shownDark.current) void run(lastOrigin.current, lastOnTop.current);
  }, [run]);

  const onRevealDone = useCallback(() => {
    if (!alive.current) return;
    setReveal(null);
    finish();
  }, [finish]);

  const setDark = useCallback(
    (dark: boolean, origin?: Point, onTop?: ReactNode) => {
      wantDark.current = dark;
      lastOrigin.current = origin;
      lastOnTop.current = onTop;
      setTarget(dark ? "dark" : "light");
      writeSetting(KEY, dark ? "dark" : "light");
      if (!busy.current) void run(origin, onTop);
    },
    [run],
  );

  // Flips from where the switch points right now, so two quick taps count as two.
  const toggle = useCallback((origin?: Point, onTop?: ReactNode) => setDark(!wantDark.current, origin, onTop), [setDark]);

  const mode = useMemo(() => ({ dark: isDark(target), setDark, toggle }), [target, phoneDark, setDark, toggle]); // eslint-disable-line react-hooks/exhaustive-deps
  const theme = isDark(shown) ? darkTheme : lightTheme;

  return (
    <ModeContext.Provider value={mode}>
      <ThemeContext.Provider value={theme}>
        <View style={{ flex: 1, backgroundColor: theme.background }}>
          {/* The part that gets pictured: the app itself, without the overlays below. */}
          <View
            ref={content}
            collapsable={false}
            style={{ flex: 1, backgroundColor: theme.background }}
            onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
          >
            {children}
          </View>
          {reveal ? (
            <ThemeReveal from={reveal.from} to={reveal.to} origin={reveal.origin} width={size.width} height={size.height} onCovered={() => covered.current?.()} onDone={onRevealDone} />
          ) : null}
          {reveal?.onTop ? (
            // Stays live above both pictures, so the switch never shows a frozen copy of itself. It
            // wears the old look until the circle starts, which covers the switch first.
            <ThemeContext.Provider value={reveal.to ? theme : reveal.fromDark ? darkTheme : lightTheme}>
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                {reveal.onTop}
              </View>
            </ThemeContext.Provider>
          ) : null}
          {fading ? (
            <Animated.View
              testID="theme-fade"
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { backgroundColor: fading.background, opacity: fade }]}
            />
          ) : null}
        </View>
      </ThemeContext.Provider>
    </ModeContext.Provider>
  );
}

export const useTheme = (): Theme => useContext(ThemeContext);

// Day or night, and a way to change it (the switch on Home). `origin` is where the circle of the
// new look grows from.
export const useThemeMode = () => useContext(ModeContext);
