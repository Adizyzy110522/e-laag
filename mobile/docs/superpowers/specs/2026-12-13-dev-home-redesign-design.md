# Dev Home redesign: stats cards, tiles, an editable name and a day/night switch

Date: 2026-12-13. App: E-laag: Dev only (`dev/`). E-Laag is not touched.

## Why

Dev's Home has grown crowded: the stats sit as three small text lines in the corner, and four
full-width cards take up most of the first screen before the place list starts. The owner wants
the stats to read as proper cards, a day/night switch they can reach from Home, a personal touch in
place of the plain "Home" title, and a calmer, tighter layout.

## What the owner sees, top to bottom

```
E-LAAG: DEV                      ( ☀ ◯ )      ← fixed
Your name ✎                                    ← fixed, tap to edit
┌────────┐ ┌────────┐ ┌────────┐
│● LIVE  │ │INSTALLS│ │STORAGE │               ← fixed
│ 1      │ │ 1      │ │ 1.2 GB │
│right now│ │0 downl.│ │▰▱▱ 10GB│
└────────┘ └────────┘ └────────┘
┌──────────────┐ ┌──────────────┐
│ icon         │ │ icon         │              ← fixed
│Municipalities│ │ Add Place    │
└──────────────┘ └──────────────┘
┌──────────────┐ ┌──────────────┐
│ icon      (4)│ │ icon         │
│ Inquiries    │ │ Events       │
└──────────────┘ └──────────────┘
RECENTLY CHANGED                               ← fixed
[ SEARCH PLACES ]                              ← fixed
place rows…                                    ← the only part that scrolls
```

1. **Top row:** the "E-LAAG: DEV" label on the left, the day/night switch on the right.
2. **The owner's name** replaces the "Home" title, in the same big title style. Tapping it turns it
   into a text field in place (same font and size, cursor at the end). Done on the keyboard, or
   tapping away, saves it. A small pencil after the name hints that it can be edited.
3. **Stats row:** three equal cards in a row, replacing the corner text.
   - LIVE: the red dot and "LIVE" label, the count big, "right now" underneath.
   - INSTALLS: the count big, "N downloads" underneath (0 until the website exists).
   - STORAGE: the GB used big ("1.2 GB"), a thin bar against the 10 GB ceiling underneath. The
     number and bar turn Carmine at 80% or more.
   - When stats can't load, the numbers show "—" (as now). Tapping any card opens Stats.
4. **Tiles:** Municipalities, Add Place, Inquiries and Events as a 2×2 grid of square tiles, each
   with its icon and title; the Inquiries tile keeps its open-count badge. The grey description
   lines go.
5. **Recently changed:** the label, the search bar and the place list. Only the list scrolls;
   everything above it stays put. Pulling the list down refreshes places, inquiries and stats.

## Cards

Home's stats cards and tiles have small corners (`radius.sm`, 6) and a hairline border
(`StyleSheet.hairlineWidth`, `t.border`) on `t.surface`. Owner's call: "not too rounded", "thin".

## The day/night switch

- A small pill. Day: a sun sits in the knob on a Parchment track. Night: the knob slides across,
  the sun turns into a crescent moon, and two tiny stars show on a Carbon track.
- Tapping it slides the knob, and the whole app fades to the other theme in about 650 ms on
  `motion.ease`.
- The choice is remembered on the phone. Until the owner first taps it, Dev keeps following the
  phone's light/dark setting.
- It's a switch for screen readers ("Night mode", on/off).

## Goals, non-goals, anti-goals

- Goals: the stats read at a glance; Home's fixed part fits on one screen with room for the list;
  the owner can switch day and night from Home.
- Non-goals: E-Laag's look; the other Dev screens' layouts (they just follow the chosen theme); a
  name shared anywhere beyond this phone.
- Anti-goals: a theme change that flashes or jumps; a top section so tall the list gets only a
  sliver; an editable name that loses what was typed.

## Constraints

- Colours from `useTheme()` tokens, `type.*` presets, uppercase tracked labels.
- Animation: built-in `Animated` with `useNativeDriver: true`, no Reanimated.
- No tests under `dev/app/`. `dev/` doesn't import `mobile/`.
- Free and offline: the name and theme choice live on the phone (`expo-sqlite/kv-store`).

## Approaches

- **Chosen: fixed header, stats row, 2×2 tiles, scrolling list.** Keeps every action on Home and
  gets back about half the height the full-width cards used, so the stats row costs nothing.
- Stats stacked in the corner: kept the corner but made cramped, short cards that looked like the
  old lines in boxes. Rejected by the owner.
- A bottom tab bar (Home / Inquiries / Events): frees the most room but changes how Dev is
  navigated everywhere. More than this asks for.

## Calls left to the builder (marked as Claude's)

- **Name:** stored on the phone only, under `elaag-dev-name`. Before one is set, the title shows
  "Your name" dimmed (`t.textDecor`). Trimmed, at most 24 characters; saving an empty name goes
  back to the placeholder.
- **Theme memory:** `elaag-dev-theme` holds `"light"` or `"dark"`; missing means follow the phone.
- **The fade:** a native-driver cross-fade of every colour isn't possible, so the switch fades a
  full-screen layer in the new background colour in (about 300 ms), swaps the theme underneath,
  then fades the layer out (about 350 ms). It reads as one smooth dip into the new theme.
- **Icons** for the sun and moon come from `@expo/vector-icons` (already in Dev).
- **The stats row** keeps the `stats-*` test IDs where they still fit; the old `StatsBadge` corner
  goes.
- **On a small phone,** the fixed part is about 560 dp tall, leaving the list at least a third of
  a Pixel-8-sized screen. If a phone is shorter than that, the tiles shrink before the list does.
