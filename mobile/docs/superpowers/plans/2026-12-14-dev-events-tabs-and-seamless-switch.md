# Dev Events tabs + seamless day/night switch: plan

**Spec:** `mobile/docs/superpowers/specs/2026-12-14-dev-events-tabs-and-seamless-switch-design.md`

Global: colours from `useTheme()`, `type.*`/`fonts.*`, uppercase labels, native-driver `Animated`
with `motion.ease`, no tests under `dev/app/`. Tests: `npx jest` and `npx tsc --noEmit` in `dev/`.

### Task 1: Events tabs (`dev/app/events/index.tsx`, test `dev/src/__tests__/EventsList.test.tsx`)

Tests first:
- "All opens first and lists Coming up, Ongoing, Ended with a divider each": order of
  `group-upcoming, rows soon/later, group-now, rows today-end/now, group-ended, row past`;
  `divider-*` present; labels "Coming up", "Ongoing", "Ended"; `events-tab-all` selected.
- "each tab lists only its group, without dividers": press `events-tab-now` → rows today-end, now
  only; no `group-*`; that tab selected.
- "tabs show their counts": tabs read 5, 2, 2, 1.
- "an empty tab says so": only upcoming events, press `events-tab-ended` → "No ended events.".

### Task 2: Live switch over the reveal

- `dev/src/capture.ts`: `measureRect(ref, timeoutMs = 100): Promise<Rect | undefined>`, with
  `Rect = { x; y; width; height }`; `measureCentre` built on it.
- `dev/src/theme.tsx`: `setDark(dark, origin?, onTop?: ReactNode)` and `toggle(origin?, onTop?)`.
  Reveal state carries `onTop` and the old look; the provider draws `onTop` after `ThemeReveal`,
  in a `ThemeContext` of the old look until `reveal.to` is set, then the new one. A queued second
  run reuses the last origin and `onTop`.
- `dev/src/components/DayNightSwitch.tsx`: split the drawing into `SwitchFace({ night, ids })`; on
  press measure the rect and pass `toggle(centre, <floating face at rect, testID "day-night-floating">)`.

Tests first (`ThemeReveal.test.tsx`): "draws the switch's live copy above both pictures, old look
then new, and drops it when done"; "no copy when the first picture fails". (`DayNightSwitch.test.tsx`):
"hands the theme a live copy of itself, placed exactly over the switch".

### Finish

Full Dev suite + typecheck, emulator check of both, final review.
