# Dev v1, Step 3: the E-Laag Dev app — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A separate Expo app, "E-laag: Dev", in `dev/`, running on the emulator. The owner can:
- sign in;
- see every place grouped by area, with search;
- add, edit and delete places against the live backend.

**Architecture:**
- **`dev/`** is its own Expo SDK 58 app (package `com.cazmire.elaag.dev`) with its own
  `node_modules` and Android build. It imports only `../shared/*` (plain TypeScript, no imports),
  through Metro `watchFolders`.
- **The look:** the Cazmire tokens move into `shared/theme.ts` as plain data, so Dev and later
  E-Laag use one copy. Dev wraps them in a small `ThemeProvider` that follows the phone's
  light/dark setting.
- **Talking to the backend:** one `createApi()` client turns every reply into data or a typed
  `ApiError`. Screens never call `fetch` themselves.
- **The token** lives in `expo-secure-store`.

**Tech Stack:**
- Expo SDK 58 (`expo ~58.1.0`), React Native 0.88.1, React 19.3, expo-router;
- `expo-secure-store`, `@expo-google-fonts/plus-jakarta-sans`;
- Jest with `jest-expo` and `@testing-library/react-native` 14 (`render` is async);
- TypeScript ~6.0.3.

**Spec:** `mobile/docs/superpowers/specs/2026-12-11-dev-app-places-design.md` (Dev app section,
plus Security, Anti-goals and Calls).

**Order change (owner, 2026-12-12):** Step 3 (Dev) is built before Step 2 (E-Laag reads the
backend). So in this plan:
- **`mobile/` gets no production changes.** The only change there is one new test file (Task 2).
- **The theme and amenity labels are copied into `shared/`.** E-Laag keeps its own copies until
  Step 2 makes `mobile/` read them from `shared/`.
- **Edits made in Dev reach E-Laag after Step 2.**

## Global Constraints

- **Separate app.**
  - `dev/` has its own `package.json`, `app.json` (name "E-laag: Dev", package
    `com.cazmire.elaag.dev`, scheme `elaagdev`) and Android project.
  - `mobile/` never imports `dev/`; Task 2's guard test enforces it.
  - `dev/` imports nothing from `mobile/`. That would pull in a second React Native copy.
- **No secrets in the app.**
  - The only config is the public API URL `https://e-laag-api.zyrell-baculi3.workers.dev`.
  - The token is stored only in `expo-secure-store`.
- **Same versions as `mobile/`.** Use exactly `expo ~58.1.0`, `react 19.3.0`,
  `react-native 0.88.1`, and the same `expo-*`, `react-native-screens`, `safe-area-context`,
  `jest-expo` and testing-library ranges. Add new Expo modules with `npx expo install`.
- **Windows build rules.** `dev/android/local.properties` holds `sdk.dir=C\:/Android/Sdk` and
  `cmake.dir=C\:/Android/Sdk/cmake/3.31.6`.
- **Two Metro servers.** Dev's Metro runs on port **8082**, so E-Laag's on 8081 can keep running.
- **Look:**
  - colours from `useTheme()`;
  - text from the `type.*` presets with Plus Jakarta Sans;
  - labels and buttons uppercase and tracked;
  - motion only with built-in `Animated` and the native driver (no Reanimated).
- **Tests** live in `dev/src/__tests__/`, never under `dev/app/`. Commands: `cd dev && npx jest`
  and `npx tsc --noEmit`.
- **Required place fields:** name, type, area, map pin (lat/lng inside Region 8) and address. All
  checking goes through `validatePlace` from `shared/places.ts`.
- **Photos aren't editable in v1.** Saves never send `images`; the backend keeps a place's photos
  when `images` is absent.
- **Git:** no commits; everything stays uncommitted on `feature/home-events-card`. Files: `dev/**`,
  `shared/**`, one test in `mobile/src/__tests__/`, and plan/ledger documents.
- **Comments** are plain, friendly English that explains the intent.

## Review Focus

1. **Saving after the token has expired, or a `401` mid-edit.** The owner is sent to sign-in with
   "Your sign-in expired. Please sign in again." and is never left on a dead form. Pinned in
   Task 7.
2. **Saving with no internet.** The form stays exactly as typed, and "No connection, try again"
   shows. Pinned in Task 7.
3. **A malformed pin** (lat/lng blank, `"10,35"` with a comma, or letters). The field error shows
   next to Latitude/Longitude, with no crash and no request. Pinned in Task 6.
4. **Tapping Save twice.** Exactly one request is sent; the button is disabled while saving.
   Pinned in Task 7.
5. **Leaving the editor with unsaved changes.** Back asks "Discard changes?" first. Pinned in
   Task 7.

---

### Task 1: Shared theme tokens and amenity labels

**Files:**
- Create: `shared/theme.ts`
- Modify: `shared/places.ts` (add `AMENITY_LABELS`)
- Test: `shared/__tests__/theme.test.ts`, `shared/__tests__/places.test.ts`

**Interfaces:**
- Produces, in `shared/theme.ts` (no imports at all):
  - `palette`, `lightTheme`, `darkTheme`, `type Theme`, `fonts`, `type` (the presets), `radius`
    and `spacing`. Values are copied exactly from `mobile/src/theme/brand.ts`.
  - `motionTiming = { fast: 300, base: 650, stagger: 70 }`.
  - `easeBezier = [0.22, 1, 0.36, 1] as const`.
- Produces, in `shared/places.ts`: `AMENITY_LABELS: Record<AmenityKey, string>`, with labels copied
  exactly from `mobile/src/data/catalog.ts`.

- [ ] **Step 1: Write the failing tests**
  - `tokens match the Cazmire palette`:
    - `palette.carbon === "#171717"`, `palette.parchment === "#F6F4F1"`,
      `palette.carmine === "#B72133"`;
    - `darkTheme.background === palette.carbon`;
    - `type.label.textTransform === "uppercase"`;
    - `easeBezier` deep-equals `[0.22, 1, 0.36, 1]`.
  - `tokens equal E-Laag's` (guards against drift until Step 2):
    - read `mobile/src/theme/brand.ts` as text;
    - for every key of `palette`, check that the `key: "value"` pair appears in that text.
  - `every amenity has a label`:
    - `Object.keys(AMENITY_LABELS)` deep-equals `[...AMENITY_KEYS]`;
    - `AMENITY_LABELS.wifi === "Wi-Fi"`, `AMENITY_LABELS.pets === "Pet friendly"`.
- [ ] **Step 2: Run** `cd shared && npm test`. Expected: FAIL (module/export missing).
- [ ] **Step 3: Implement** both files.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: PASS.

---

### Task 2: `dev/` project scaffold, and the import guard in `mobile/`

**Files:**
- Create:
  - `dev/package.json` (`main: expo-router/entry`; scripts `start: expo start --port 8082`,
    `android: expo run:android --port 8082`, `test: jest`; jest preset `jest-expo`);
  - `dev/app.json` (see Global Constraints; plugins `expo-router`, `expo-font`,
    `expo-secure-store`, `expo-splash-screen`; `userInterfaceStyle: automatic`);
  - `dev/metro.config.js` (`getDefaultConfig(__dirname)` plus
    `config.watchFolders = [path.resolve(__dirname, "../shared")]`);
  - `dev/tsconfig.json` (extends `expo/tsconfig.base`, strict, `types: ["jest"]`, include
    `**/*.ts(x)` and `../shared/*.ts`);
  - `dev/.gitignore` (`node_modules`, `.expo`, `android`, `ios`; the Android project is generated
    by prebuild);
  - `dev/src/config.ts` (`export const API_URL = "https://e-laag-api.zyrell-baculi3.workers.dev"`);
  - `dev/src/theme.tsx`;
  - `dev/app/_layout.tsx` (loads the 4 Plus Jakarta weights, `ThemeProvider`, a header-less
    `Stack`; nothing else yet);
  - `dev/app/index.tsx` (temporary: the title "E-LAAG: DEV" in `type.label`);
- Create: `mobile/src/__tests__/noDevImports.test.ts`
- Test: `dev/src/__tests__/theme.test.tsx`, `mobile/src/__tests__/noDevImports.test.ts`

**Interfaces:**
- Consumes: `shared/theme.ts` (Task 1).
- Produces, in `dev/src/theme.tsx`:
  - `ThemeProvider` (follows `useColorScheme()`; no stored setting);
  - `useTheme(): Theme`;
  - `motion = { ease: Easing.bezier(...easeBezier), ...motionTiming }`;
  - re-exports of `palette`, `fonts`, `type`, `radius` and `spacing`.

- [ ] **Step 1: Write the failing tests**
  - `dev: dark phone gets the dark theme`:
    - mock `useColorScheme` to return `"dark"`;
    - render a probe component that prints `useTheme().background`;
    - expect `"#171717"`.
    - Also check light gives `"#F6F4F1"`.
  - `mobile: no file imports from dev/`:
    - walk `mobile/app` and `mobile/src` for `.ts`/`.tsx` files;
    - for each `import … from "x"` or `require("x")` with a relative `x`, resolve it against the
      file's folder;
    - fail if the resolved path is inside `<repo>/dev`;
    - also fail on any bare specifier starting with `dev/`;
    - a sanity case: the scanner flags the synthetic line `import x from "../../dev/app"` placed
      in `mobile/src/data/fake.ts` (as a string, not a file).
- [ ] **Step 2: Run** `cd dev && npm install && npx jest`, then
  `cd ../mobile && npx jest src/__tests__/noDevImports.test.ts`. Expected: dev FAILS (no theme);
  mobile's real-tree case PASSES and its sanity case FAILS until the scanner exists.
- [ ] **Step 3: Implement** the scaffold. Copy dependency versions from `mobile/package.json`, then
  run `npx expo install expo-secure-store`.
  - If Jest won't transform `../shared/*.ts`, the fix is a Jest/Babel config change only (for
    example `transformIgnorePatterns` or a `babel.config.js` with
    `babelrcRoots: [".", "../shared"]`). Ledger it as a ruling.
- [ ] **Step 4: Run** `cd dev && npx jest && npx tsc --noEmit`; then
  `cd ../mobile && npx jest && npx tsc --noEmit`. Expected: all PASS. `mobile`'s count is 402 + the
  new tests.

---

### Task 3: Dev runs on the emulator (Android build)

**Files:**
- Generated: `dev/android/` (by prebuild; git-ignored)
- Create: `dev/android/local.properties` (the two lines from Global Constraints)

No unit test: this task's proof is the app on screen.

- [ ] **Step 1: Run** `cd dev && npx expo prebuild -p android`. Then write `local.properties`.
  Expected: `dev/android/` exists, with `applicationId "com.cazmire.elaag.dev"` in
  `app/build.gradle`.
- [ ] **Step 2: Run** `npx expo run:android --port 8082`. The emulator must already be booted.
  - Expected:
    - the build succeeds;
    - "E-laag: Dev" installs next to E-Laag;
    - the screen shows "E-LAAG: DEV".
  - Take a screenshot to check.
  - If the C++ build fails, compare with `mobile/android/` (CMake 3.31.6, SDK path) before
    changing anything.
- [ ] **Step 3: Check** `adb shell pm list packages | grep elaag`. Expected: both
  `com.cazmire.elaag` and `com.cazmire.elaag.dev`.

---

### Task 4: The API client

**Files:**
- Create: `dev/src/api.ts`
- Test: `dev/src/__tests__/api.test.ts`

**Interfaces:**
- Consumes: `Place`, `PlaceInput` (`shared/places.ts`); `API_URL`.
- Produces:
  - `class ApiError extends Error { kind: "offline" | "unauthorized" | "wrong_password" | "rate_limited" | "invalid" | "not_found" | "server"; fieldErrors?: Record<string, string>; retryAfter?: number }`
  - `createApi(opts: { baseUrl: string; fetch?: typeof fetch; getToken: () => string | null; timeoutMs?: number })`
    returns:
    - `signIn(password: string): Promise<{ token: string; expiresAt: number }>`
    - `listPlaces(): Promise<{ version: number; places: Place[] }>`
    - `createPlace(input: PlaceInput): Promise<Place>`
    - `updatePlace(id: string, input: PlaceInput): Promise<Place>`
    - `deletePlace(id: string): Promise<void>`
  - Writes send `Authorization: Bearer <token>` and `Content-Type: application/json`.
  - `timeoutMs` defaults to 15000 (through `AbortController`).

- [ ] **Step 1: Write the failing tests** (an injected fake `fetch`; no network)
  - `signIn posts the password and returns the token`: checks the URL `…/v1/session`, method
    POST, and the body `{"password":"pw"}`.
  - `status codes map to error kinds`:
    - 401 with `wrong_password` → `"wrong_password"`;
    - 401 with `unauthorized` → `"unauthorized"`;
    - 429 `{retryAfter: 600}` → `"rate_limited"`, with `retryAfter === 600`;
    - 400 `{error: "invalid", errors: {name: "…"}}` → `"invalid"`, with `fieldErrors.name`;
    - 404 → `"not_found"`;
    - 500 → `"server"`.
  - `a reply that isn't JSON is a server error`.
  - `a network failure or timeout is offline`: fetch rejects with `TypeError` → `"offline"`; a
    fetch that never resolves, with `timeoutMs: 10` → `"offline"`.
  - `writes carry the token`:
    - `updatePlace("matalom-3", input)` sends PUT `…/v1/places/matalom-3` with
      `Authorization: Bearer tkn`;
    - the body has no `images` key when the input had none;
    - the id is URL-encoded.
  - `createPlace returns the place the server made`: the response
    `{version: 2, place: {id: "bato-x-0000", …}}` gives back `place`.
- [ ] **Step 2: Run** `npx jest src/__tests__/api.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit`. Expected: PASS.

---

### Task 5: Session and the sign-in screen

**Files:**
- Create: `dev/src/session.tsx`, `dev/app/sign-in.tsx`
- Modify: `dev/app/_layout.tsx` (wrap in `SessionProvider`; the guard sends a missing session to
  `/sign-in`)
- Test: `dev/src/__tests__/session.test.tsx`, `dev/src/__tests__/SignIn.test.tsx`

**Interfaces:**
- Consumes: `createApi`, `ApiError` (Task 4).
- Produces, in `session.tsx`:
  - `SessionProvider`;
  - `useSession(): { token: string | null; ready: boolean; api: ReturnType<typeof createApi>; signIn(password: string): Promise<void>; signOut(reason?: "expired"): Promise<void>; notice: string | null }`.
    - It saves `{token, expiresAt}` under the SecureStore key `elaag-dev-session`.
    - On load, an expired or unreadable session is deleted and treated as signed out.
    - `signOut("expired")` sets `notice` to "Your sign-in expired. Please sign in again."
- Sign-in screen:
  - the title "E-LAAG: DEV";
  - a password field (`secureTextEntry`, `testID="password"`);
  - a "SIGN IN" button (`testID="sign-in"`, disabled while empty or busy);
  - shows `notice` if it is set.
  - Error copy:
    - `wrong_password` → "That password isn't right.";
    - `rate_limited` → "Too many tries. Try again in N minutes." (N = ceil(retryAfter / 60));
    - `offline` → "No connection, try again.";
    - anything else → "Something went wrong. Try again."

- [ ] **Step 1: Write the failing tests** (mock `expo-secure-store` with an in-memory map; mock
  the api)
  - `a saved, unexpired session signs you in on launch`.
  - `an expired session is cleared on launch`: `expiresAt` in the past → `token === null` and the
    key is deleted.
  - `signIn saves the token; signOut clears it`.
  - `signOut("expired") leaves a notice for the sign-in screen`.
  - Sign-in screen:
    - a wrong password shows "That password isn't right." and keeps the field filled;
    - 429 `retryAfter: 600` → "Too many tries. Try again in 10 minutes.";
    - offline shows "No connection, try again.";
    - the button is disabled while the request is pending;
    - success navigates to `/` (mocked `router.replace`).
- [ ] **Step 2: Run** `npx jest`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit`. Expected: PASS.

---

### Task 6: The places list, and the form model

**Files:**
- Create: `dev/src/groupPlaces.ts`, `dev/src/placeForm.ts`, `dev/app/index.tsx` (replaces the
  temporary screen)
- Test: `dev/src/__tests__/groupPlaces.test.ts`, `dev/src/__tests__/placeForm.test.ts`,
  `dev/src/__tests__/Places.test.tsx`

**Interfaces:**
- Produces, in `groupPlaces.ts`:
  - `groupByArea(places: Place[], query: string): { area: { id: string; name: string }; places: Place[] }[]`
    - Area order follows `AREAS`, and places keep the server's order.
    - The query matches name, address or type, case- and space-insensitive.
    - Areas with no matches are left out.
- Produces, in `placeForm.ts`:
  - `type PlaceForm`: every editable `Place` field, with `lat`/`lng` as strings and lists as
    arrays.
  - `emptyForm(): PlaceForm`
  - `toForm(place: Place): PlaceForm`
  - `fromForm(form: PlaceForm): unknown` (input for `validatePlace`; never includes `images` or
    `id`)
    - `lat`/`lng` are parsed with `Number(s.trim())`.
    - A comma or blank → `NaN`, so the validator reports it.
  - `formErrors(form): Record<string, string>` (`validatePlace(fromForm(form))` errors, or `{}`)
  - `todayLabel(now: Date): string` → e.g. `"December 11, 2026"`
- List screen:
  - a search field (`testID="search"`);
  - a "+ NEW PLACE" button → `/place/new`;
  - area headers in `type.label`;
  - each row shows the name and the `type · address`, and a tap → `/place/<id>`;
  - pull to refresh;
  - it loads on focus through `useSession().api.listPlaces()`;
  - `unauthorized` → `signOut("expired")`;
  - offline → "No connection, try again." with a RETRY button.

- [ ] **Step 1: Write the failing tests**
  - `groupByArea`:
    - the 24 sample places (import `mobile`'s mock in the test only) give 3 groups, Matalom →
      Bato → Hilongos, with 8 each;
    - query `"resort"` keeps only Resorts;
    - a query with no match → `[]`.
  - `placeForm`:
    - `fromForm(toForm(p))` passes `validatePlace` for every sample place;
    - its output has no `images` key;
    - `lat "10,35"`, `""` or `"abc"` → `formErrors` has `location.lat`;
    - `todayLabel(new Date(2026, 11, 11)) === "December 11, 2026"`.
  - `Places screen`:
    - it renders 3 area headers and 24 rows from a mocked `listPlaces`;
    - typing "bato plaza"-style text filters the rows;
    - `unauthorized` calls `signOut("expired")`;
    - offline shows the retry message, and RETRY calls `listPlaces` again.
- [ ] **Step 2: Run** `npx jest`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit`. Expected: PASS.

---

### Task 7: The place editor (add, edit, delete)

**Files:**
- Create: `dev/app/place/[id].tsx`, plus `dev/src/components/form.tsx` (`Field`, `ChipPicker`,
  `ToggleChips`, `ListEditor`, `PairListEditor`)
- Test: `dev/src/__tests__/Editor.test.tsx`

**Interfaces:**
- Consumes: `placeForm.ts` (Task 6), `useSession` (Task 5), `PLACE_TYPES`, `AREAS`,
  `AMENITY_KEYS`, `AMENITY_LABELS`.
- **The screen:**
  - `id === "new"` → `emptyForm()`; otherwise it loads the place from `listPlaces()` by id.
  - Sections, in this order:
    - Name; Type (`ChipPicker`, 7); Area (`ChipPicker`, 3);
    - Address; Landmark; Latitude; Longitude;
    - Hours (label + time rows); Open days (7 toggles, Sun–Sat); Availability note;
    - Amenities (10 toggles, labelled); Facilities; Fees (label + amount); Policies; Phones;
    - Facebook; Verified (with a "TODAY" button that fills in `todayLabel(new Date())`).
  - **SAVE:**
    - Runs `formErrors` first. Errors show under their fields (keys as in `validatePlace`; list
      errors under the list), and nothing is sent.
    - Otherwise it calls `createPlace`/`updatePlace`.
    - On success it goes back to the list.
    - SAVE is disabled while saving.
  - **Server errors:**
    - `invalid` → field errors from `fieldErrors`;
    - `offline` → "No connection, try again." with the form untouched;
    - `unauthorized` → `signOut("expired")`;
    - `not_found` → "This place was deleted elsewhere."
  - **DELETE** (edit mode only):
    - `Alert.alert("Delete <name>?", "This removes it from E-Laag for everyone.", [Cancel, Delete])`;
    - Delete → `deletePlace` → back to the list.
  - **Back with unsaved changes** (the form differs from what was loaded) →
    `Alert.alert("Discard changes?", …, [Keep editing, Discard])`.

- [ ] **Step 1: Write the failing tests** (mock the api and `router`; spy on `Alert.alert` and
  press its buttons through the spy)
  - `new place: missing required fields show errors and send nothing`: SAVE on an empty form shows
    the messages for name, type, area, address and pin; `createPlace` isn't called.
  - `new place: a valid form creates and goes back`: fill the required fields (lat `10.33`, lng
    `124.79`) → `createPlace` is called once with an input whose `name` is trimmed and which has
    no `images` → `router.back()`.
  - `edit: loads the place and saves changes`: `matalom-3` → the name field shows its name;
    change it → `updatePlace("matalom-3", …)`.
  - `double tap sends one request`: press SAVE twice before the promise resolves →
    `updatePlace` is called once.
  - `offline keeps the form`: `updatePlace` rejects with offline → the message shows and the typed
    name is still there.
  - `expired sign-in`: rejects with unauthorized → `signOut("expired")` is called.
  - `server field errors show under the field`: invalid `{ "location.address": "Address is required." }`
    → that text is rendered.
  - `TODAY fills the verified date`: with fake timers set to 2026-12-11, the field becomes
    "December 11, 2026".
  - `amenity toggles round-trip`: toggling "Wi-Fi" on puts `"wifi"` in the saved `amenities`.
  - `delete asks first, naming the place`: the title is "Delete <name>?"; Cancel → no call;
    Delete → `deletePlace("matalom-3")` → back.
  - `back with unsaved changes asks first`; `back with no changes leaves straight away`.
- [ ] **Step 2: Run** `npx jest`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit` in `dev/`, and `npm test` in `shared/`.
  Expected: PASS.

---

### Task 8: Walk through it on the emulator with the owner (needs the Dev password set)

No code unless something is found. This uses the live backend, so it changes real data. Use a
throwaway place.

- [ ] **Step 1:** The owner has set `OWNER_PASSWORD_HASH` (backend plan, Task 6 Step 4). Then
  start Dev's Metro on 8082 and open "E-laag: Dev" on the emulator.
- [ ] **Step 2:** The owner signs in. Meanwhile `npx wrangler tail` runs in `backend/`. Expected:
  the list shows 24 places in 3 areas, and the tail shows no `exceededCpu`. This closes the
  backend's CPU check.
- [ ] **Step 3:** Add "Test Spot" in Bato (any pin inside Leyte). Expected: it appears at the end
  of Bato; `curl …/v1/version` → 2.
- [ ] **Step 4:** Edit its name, then delete it. Expected: the list updates each time;
  `/v1/places` has 24 again; the version is 4; `matalom-*` places still have their photos.
- [ ] **Step 5:** Screenshots of the sign-in, list and editor screens go to the owner.

---

### Later (not in this plan): standalone release APK

The spec's sideloaded release build needs a signing keystore. It is created by the owner and kept
outside the repo (`C:\dev\keys\`). It gets its own short plan once the owner is happy with the
prototype.
