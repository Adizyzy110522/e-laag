# Theme switch in Settings — design

**Size:** small change. **Status:** approved by the owner, 2026-12-01.

## Why

The owner wants to flip between light and dark mode inside the app to check how every screen looks
in each theme. It's a preview tool for now; it may later stay as a user-facing option.

## What

- Settings shows an **APPEARANCE** label and the existing `ThemeSwitch` (System / Light / Dark),
  above the offline-download block.
- Tapping a segment recolors the whole app at once (this already works through `ThemeProvider`).
- The choice is **remembered** on the device, so it survives a full reload and an app restart.

## Approaches considered

- **A. Show the switch only.** About 5 lines, but the choice resets to System on every reload, which
  gets in the way of checking screens. Not picked.
- **B. Show the switch and remember the choice.** Picked: reloads happen constantly while checking
  screens, and this is also the finished version if the option stays for users.

## How

- Storage: `expo-sqlite/kv-store` (`Storage`), already installed. No new dependency.
  - Key: `theme-mode`. Values: `system` | `light` | `dark`.
  - `ThemeProvider` reads it with `getItemSync` for its initial state, so the app opens in the saved
    theme with no flash of the other one.
  - Changing the mode writes it with `setItemSync`.
  - A missing, unknown or unreadable value means `system`. A failing read or write never crashes the
    app; it just falls back to `system` / keeps the in-memory choice.
- Settings: render `<Text style={type.label}>APPEARANCE</Text>` and `<ThemeSwitch />`, colours from
  `useTheme()` as usual.

## Non-goals

- No change to the palettes, the switch's look, or other screens.
- No per-screen theme overrides.

## Left to the builder

- Exact spacing on the Settings screen, following the existing `padding: 24, gap: 12`.
- Tests (in `src/`, never `app/`): saved mode is loaded on start; changing mode saves it; bad stored
  value falls back to `system`; Settings shows the switch.
