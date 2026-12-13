# Dev: a seamless day/night switch (circle reveal) and no blink between pages

Date: 2026-12-13. App: E-laag: Dev only (`dev/`). Follows the Dev Home redesign.

## Why

Two things break the calm feel of Dev:

- **The day/night switch dips through a solid sheet.** A layer in the new background colour fades
  over the screen, the colours change underneath, then it fades away. For a moment the owner's
  cards and text disappear.
- **Pages blink when switching.** Dev cross-fades pages. While both are half see-through, two layers
  behind them show: React Navigation's default light-grey background and the Android window, which
  follows the phone's light/dark setting, not Dev's switch. In night mode it's a bright blink.

## What the owner sees

### The switch

Tapping the sun/moon switch, the knob slides at once, and the new look spreads out in a circle
from the switch until it fills the screen (about 650 ms on `motion.ease`). Nothing blanks out: the
old look stays visible outside the circle and the new look is visible inside it. Afterwards
everything is live again.

### Pages

Moving between pages still cross-fades, but nothing behind the pages shows through in a
different colour: everything behind them is Dev's own Parchment (day) or Carbon (night).

## How (decided)

- **The reveal uses two pictures of the screen.** On tap:
  1. Take a picture of the app as it is (the old look) and lay it over everything at once.
  2. Switch the colours underneath, wait for them to draw, and take a second picture (the new look).
  3. Grow a circle holding the new picture from the switch's centre until it covers the screen.
  4. Take both pictures away.

  The pictures come from `react-native-view-shot` (free; Expo supports it). The circle is a
  clipped round view scaled up on the native driver, with the picture inside it counter-scaled so
  it stays put.
- **Everything behind the pages follows Dev's theme:**
  - React Navigation gets Dev's colours (`ThemeProvider`, `DarkTheme` and `DefaultTheme` from
    `expo-router`), with `background` and `card` set to `t.background`.
  - The app's outer wrapper is filled with `t.background`.
  - The Android window background is set to `t.background` with `expo-system-ui` whenever the
    colours change.
- Both new packages add native code, so the Dev development build on the emulator is rebuilt once,
  and so is the APK.

## Goals, non-goals, anti-goals

- Goals: the switch never blanks the screen; no blink between pages in either theme.
- Non-goals: E-Laag; changing which pages exist or how they cross-fade; the inquiry work (next,
  separate).
- Anti-goals: a reveal that freezes on a picture (the screen must always come back live); a switch
  that does nothing when a picture can't be taken; jank from animating on the JS thread.

## Constraints

- Built-in `Animated` with `useNativeDriver: true`; `motion.ease`; no Reanimated.
- Colours from `useTheme()` tokens. Free, offline. No tests under `dev/app/`.

## Approaches

- **Chosen: picture cross-fade with a circle spread.** Seamless, native-driver smooth, one small
  library.
- Softer dip (a partly transparent sheet): no rebuild, but it's still a dim, not a colour change.
- Animating every colour: breaks the native-driver rule and touches every component. Ruled out.

## Calls left to the builder (marked as Claude's)

- **If a picture can't be taken** (an error, or an odd device), the switch falls back to the
  current dip, so it always works.
- **Taps during a reveal** aren't lost. The knob follows the last tap, and once the reveal ends, if
  the colours don't match the last tap, another reveal runs.
- **The circle grows from the switch's centre,** measured when tapped, to the farthest screen
  corner. If it can't be measured, it grows from the top-right corner.
- **The status bar icons** flip when the colours switch, under the old picture.
- **The short wait between the tap and the circle starting** (taking the pictures, typically
  100–300 ms) is accepted. The knob is already moving, so it reads as one motion.
