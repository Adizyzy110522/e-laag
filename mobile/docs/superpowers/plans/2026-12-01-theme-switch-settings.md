# Theme Switch in Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the existing System / Light / Dark switch on Settings and remember the choice across reloads and restarts.

**Architecture:** A tiny `themeStorage` module wraps `expo-sqlite/kv-store` (loaded lazily, every call guarded) and exposes `loadThemeMode` / `saveThemeMode`. `ThemeProvider` reads the saved mode synchronously for its first render and saves on every change. Settings renders an APPEARANCE label and the existing `ThemeSwitch`.

**Tech Stack:** Expo SDK 58, React Native 0.88, TypeScript, `expo-sqlite/kv-store`, Jest (`jest-expo`) + `@testing-library/react-native`.

**Spec:** `mobile/docs/superpowers/specs/2026-12-01-theme-switch-settings-design.md`

## Global Constraints

- Storage key: `theme-mode`. Stored values: `system` | `light` | `dark`.
- Anything missing, unknown or unreadable means `system`. Storage failures never crash the app.
- No new dependencies. Colours only from `useTheme()`; label uses `type.label`.
- Test files live under `mobile/src/`, never `mobile/app/` (expo-router would bundle them as screens).
- Code comments: plain, friendly English that explains intent.
- Commands run from `mobile/`. Tests: `npx jest <path>`. Types: `npx tsc --noEmit`.

## Review Focus

1. **Storage read throws** (native module missing, e.g. in Jest or web): app starts in `system`, no crash — tested in Task 1.
2. **Stored value is garbage** (`"purple"`, `""`): treated as `system` — tested in Task 1.
3. **Storage write throws**: the in-memory mode still changes, no crash — tested in Task 1 and Task 2.
4. **Every existing test file imports `brand.ts`**: importing it must not touch native SQLite at module load — covered by the lazy `require` in Task 1 and by the full suite run in Task 3.
5. **First render uses the saved mode** (no flash of the other theme): tested in Task 2.

---

### Task 1: `themeStorage` — load and save the mode safely

**Files:**
- Create: `mobile/src/theme/themeStorage.ts`
- Test: `mobile/src/theme/__tests__/themeStorage.test.ts`

**Interfaces:**
- Consumes: `ThemeMode` type from `mobile/src/theme/brand.ts` (type-only import, so no import cycle at runtime).
- Produces: `loadThemeMode(): ThemeMode` and `saveThemeMode(mode: ThemeMode): void`, exported from `src/theme/themeStorage.ts`.

- [ ] **Step 1: Write the failing tests**

Mock the store with a virtual factory whose `getItemSync` / `setItemSync` are `jest.fn()`s you can reconfigure per test (`jest.mock("expo-sqlite/kv-store", () => ({ __esModule: true, default: { getItemSync: mockGet, setItemSync: mockSet } }))`).

```ts
it("returns the saved mode", () => { mockGet.mockReturnValue("dark"); expect(loadThemeMode()).toBe("dark"); });
it("reads the theme-mode key", () => { loadThemeMode(); expect(mockGet).toHaveBeenCalledWith("theme-mode"); });
it("falls back to system when nothing is saved", () => { mockGet.mockReturnValue(null); expect(loadThemeMode()).toBe("system"); });
it("falls back to system for an unknown value", () => { mockGet.mockReturnValue("purple"); expect(loadThemeMode()).toBe("system"); });
it("falls back to system when reading throws", () => { mockGet.mockImplementation(() => { throw new Error("no native module"); }); expect(loadThemeMode()).toBe("system"); });
it("saves under theme-mode", () => { saveThemeMode("light"); expect(mockSet).toHaveBeenCalledWith("theme-mode", "light"); });
it("does not throw when saving fails", () => { mockSet.mockImplementation(() => { throw new Error("disk full"); }); expect(() => saveThemeMode("dark")).not.toThrow(); });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx jest src/theme/__tests__/themeStorage.test.ts`
Expected: FAIL — cannot find module `../themeStorage`.

- [ ] **Step 3: Implement `loadThemeMode` and `saveThemeMode` in `src/theme/themeStorage.ts`**

Get the store with `require("expo-sqlite/kv-store").default` **inside** each function's `try` block (not a top-level import), so importing this file never touches native code. Accept only the three valid strings; everything else and every exception returns `"system"`. `saveThemeMode` swallows errors.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx jest src/theme/__tests__/themeStorage.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add src/theme/themeStorage.ts src/theme/__tests__/themeStorage.test.ts
git commit -m "feat(theme): remember the theme mode on the device"
```

---

### Task 2: `ThemeProvider` starts from the saved mode and saves changes

**Files:**
- Modify: `mobile/src/theme/brand.ts` (the `ThemeProvider` function, ~lines 66-77)
- Test: `mobile/src/theme/__tests__/ThemeProvider.test.tsx`

**Interfaces:**
- Consumes: `loadThemeMode`, `saveThemeMode` from Task 1.
- Produces: unchanged public API — `ThemeProvider`, `useTheme()`, `useThemeMode()` returning `{ mode, setMode, theme, isDark }`.

- [ ] **Step 1: Write the failing tests**

`jest.mock("../themeStorage", () => ({ loadThemeMode: jest.fn(() => "system"), saveThemeMode: jest.fn() }))`. Render a small probe component inside `ThemeProvider` that shows `mode` and `theme.background` as text and has a pressable calling `setMode("dark")`.

```ts
it("first render uses the saved mode", () => { (loadThemeMode as jest.Mock).mockReturnValue("dark"); render(<Probe />); expect(screen.getByText("mode:dark")).toBeTruthy(); expect(screen.getByText(`bg:${darkTheme.background}`)).toBeTruthy(); });
it("reads storage only once", () => { render(<Probe />); fireEvent.press(screen.getByText("go dark")); expect(loadThemeMode).toHaveBeenCalledTimes(1); });
it("changing the mode saves it", () => { render(<Probe />); fireEvent.press(screen.getByText("go dark")); expect(saveThemeMode).toHaveBeenCalledWith("dark"); expect(screen.getByText("mode:dark")).toBeTruthy(); });
it("mode still changes when saving throws", () => { (saveThemeMode as jest.Mock).mockImplementation(() => { throw new Error("x"); }); render(<Probe />); fireEvent.press(screen.getByText("go dark")); expect(screen.getByText("mode:dark")).toBeTruthy(); });
```

(The last test guards the provider even though Task 1's `saveThemeMode` already swallows errors.)

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx jest src/theme/__tests__/ThemeProvider.test.tsx`
Expected: FAIL — first test shows `mode:system`; save test sees no `saveThemeMode` call.

- [ ] **Step 3: Update `ThemeProvider` in `src/theme/brand.ts`**

Initialise state with the lazy form `useState<ThemeMode>(loadThemeMode)` (read once, before the first paint). Replace the exposed `setMode` with a function that sets state, then calls `saveThemeMode` inside `try { } catch { }`. Add a one-line comment saying the choice is remembered between launches.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx jest src/theme/__tests__/ThemeProvider.test.tsx`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add src/theme/brand.ts src/theme/__tests__/ThemeProvider.test.tsx
git commit -m "feat(theme): start in the saved theme and save every change"
```

---

### Task 3: Settings shows the APPEARANCE switch

**Files:**
- Modify: `mobile/app/settings.tsx`
- Test: `mobile/src/__tests__/Settings.test.tsx`

**Interfaces:**
- Consumes: `ThemeSwitch` from `src/components/brand.tsx` (already exists, labels `System` / `Light` / `Dark`); `ThemeProvider` and `darkTheme` from `src/theme/brand.ts`.
- Produces: nothing new.

- [ ] **Step 1: Write the failing tests**

Mock `react-native-safe-area-context` the same way as `src/__tests__/Home.test.tsx`, and mock `../theme/themeStorage` as in Task 2. Render `<ThemeProvider><Settings /></ThemeProvider>` (`Settings` from `../../app/settings`).

```ts
it("shows the APPEARANCE label and the three options", () => { expect(screen.getByText("APPEARANCE")).toBeTruthy(); ["System", "Light", "Dark"].forEach((l) => expect(screen.getByText(l)).toBeTruthy()); });
it("tapping Dark saves dark", () => { fireEvent.press(screen.getByText("Dark")); expect(saveThemeMode).toHaveBeenCalledWith("dark"); });
it("tapping Dark turns the screen background dark", () => { fireEvent.press(screen.getByText("Dark")); expect(screen.getByTestId("settings-screen")).toHaveStyle({ backgroundColor: darkTheme.background }); });
it("still shows the offline download button", () => { expect(screen.getByText("DOWNLOAD FOR OFFLINE")).toBeTruthy(); });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx jest src/__tests__/Settings.test.tsx`
Expected: FAIL — `APPEARANCE` not found.

- [ ] **Step 3: Update `app/settings.tsx`**

Add `testID="settings-screen"` to the root `View`. Above the offline text, add `<Text style={[type.label, { color: t.textSecondary }]}>APPEARANCE</Text>` and `<ThemeSwitch />`, inside the existing `padding: 24, gap: 12` block or a sibling block with the same spacing (builder's call).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx jest src/__tests__/Settings.test.tsx`
Expected: PASS, 4 tests.

- [ ] **Step 5: Run the whole suite and the type check**

Run: `npx jest` then `npx tsc --noEmit`
Expected: all suites pass (previously 32 suites / 293 tests, now 35 / 308); `tsc` prints nothing.

- [ ] **Step 6: Check it on the emulator**

With Metro running, open Settings, tap Dark, then reload (`R R` in the emulator). Expected: the app comes back in dark mode.

- [ ] **Step 7: Commit**

```bash
git add app/settings.tsx src/__tests__/Settings.test.tsx
git commit -m "feat(settings): appearance switch for system, light and dark"
```
