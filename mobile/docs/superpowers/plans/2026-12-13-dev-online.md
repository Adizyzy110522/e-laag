# Dev Is Online Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner flips an Online/Offline switch in Dev; E-Laag shows a green dot and a "Dev is online!" balloon
on Home's Report-to-Dev icon, and an online/offline line on the Report screen.

**Architecture:**
- **Backend:**
  - keeps one value, `dev_online`, in the existing `meta` table;
  - `GET /v1/version` returns it as `devOnline`, and the owner-only `PUT /v1/presence` sets it;
  - a SQLite-backed Durable Object, `PresenceLine`, holds hibernating WebSockets opened through
    `GET /v1/presence/live`, and sends every flip to them.
- **Dev:** reads the status through `/v1/version` and saves it through `/v1/presence`.
- **E-Laag:**
  - a `PresenceProvider` holds the status in memory, fed by the 5-minute check-in and the live line;
  - Home and Report ask for the line while they're in view.

**Tech Stack:**
- Cloudflare Worker (vitest pool);
- Expo SDK 58 and React Native, with built-in `Animated` on the native driver;
- Jest with RNTL 14 (`render` and `fireEvent` are async).

**Spec:** `mobile/docs/superpowers/specs/2026-12-13-dev-online-design.md`

## Global Constraints

**Colours and type**
- Colours come only from `useTheme()` tokens. The new token is `online`: `#4F8A68` by day and `#6FA585` at night.
- Labels and buttons use uppercase literal strings with `type.label` or `type.button`. The balloon's "Dev is online!"
  is sentence case.

**Copy (exact)**
- "Dev is online!"
- "Dev is offline, but you can still send your report and concerns!"
- "Couldn't save that."
- Switch labels: "OFFLINE" and "ONLINE".

**Motion**
- `Animated` with `useNativeDriver: true` and `motion.ease`. No Reanimated.
- Home's tuned intro choreography must not change. The dot and balloon wait for `introSettled`.

**Behaviour**
- Presence is fully manual; nothing turns it off automatically.
- Setting presence does not bump the content `version`.
- **Request budget:**
  - the live line opens only while Home or Report is in view and the app is in front;
  - a 2 s grace period bridges Home → Report;
  - pings go every 30 s and are answered by the Durable Object's auto-response;
  - reconnects wait 1, 2, 4, 8 … s, capped at 60 s, and don't retry with no internet.

**Code rules**
- `dev/` and `mobile/` never import each other.
- No tests under `mobile/app/` or `dev/app/`.
- Code comments are plain, friendly English.

**Process**
- No commits until the owner asks, and no attribution trailers.
- The Worker deploy needs the owner's OK.

## Review Focus

1. **Old Worker still live.** Before the deploy, `/v1/version` has no `devOnline`. E-Laag must treat that as unknown
   and show nothing, never "offline". Task 6 pins this.
2. **Dev's switch on first load.** If reading presence fails, the switch stays disabled (dimmed) rather than showing a
   guessed state. Task 5 pins this.
3. **Quick double-flips in Dev.** A second tap while a save is in flight is ignored, so the stored value and the switch
   can't drift apart. Task 5 pins this.
4. **Status changing to online while Home is open.** The balloon pops once per change from not-online to online, not
   on every 5-minute check that repeats `true`. Task 8 pins this.
5. **A drop mid-session or no internet.** The line retries on the slowing waits, never in a tight loop, and stops
   retrying when the screen leaves or the app goes to the background. Task 7 pins this.
6. **Junk body to `PUT /v1/presence`.** `{online:"yes"}`, `{}` and invalid JSON each get a 400 and leave the value
   unchanged. Task 2 pins this.

---

### Task 1: The `online` colour

**Files:**
- Modify: `shared/theme.ts`
- Modify: `mobile/src/theme/brand.ts`
- Test: `shared/__tests__/theme.test.ts`

**Interfaces:**
- Produces:
  - `palette.sage = "#4F8A68"` and `palette.sageLight = "#6FA585"`, in both files;
  - `lightTheme.online = palette.sage` and `darkTheme.online = palette.sageLight`;
  - so `t.online` exists in both apps. Dev re-exports the shared theme.

- [ ] **Step 1: Write the failing test** in `shared/__tests__/theme.test.ts`:
  ```ts
  it("has the matte green for Dev being online", () => {
    expect(palette.sage).toBe("#4F8A68");
    expect(palette.sageLight).toBe("#6FA585");
    expect(lightTheme.online).toBe("#4F8A68");
    expect(darkTheme.online).toBe("#6FA585");
  });
  ```
  Import `lightTheme` too.
- [ ] **Step 2: Run it.**
  - Run: `npm test` in `shared/`.
  - Expected: FAIL (`palette.sage` is undefined).
- [ ] **Step 3: Implement.**
  - Add the two palette entries and the `online` token to `shared/theme.ts`.
  - Copy the same lines into `mobile/src/theme/brand.ts`. The existing "tokens equal E-Laag's" test checks the palette
    copy.
- [ ] **Step 4: Run the checks.**
  - Run: `npm test` in `shared/`, then `npx tsc --noEmit` in `shared/`, `mobile/` and `dev/`.
  - Expected: all pass.

### Task 2: Backend presence

**Files:**
- Modify: `backend/src/index.ts`
- Create: `backend/test/presence.test.ts`

**Interfaces:**
- Produces:
  - `GET /v1/version` returns `{ version: number, devOnline: boolean }`. A missing `meta` row means `false`.
  - `PUT /v1/presence` takes the body `{ online: boolean }` and the header `Authorization: Bearer <owner token>`.
  - Its answers:

    | Case | Status | Body |
    |---|---|---|
    | saved | 200 | `{ online }` |
    | no or bad sign-in | 401 | — |
    | bad body | 400 | `{ error: "bad_request" }` |

- [ ] **Step 1: Write the failing tests** in `backend/test/presence.test.ts`. Copy the `call` and `signIn` helpers
  from `inquiries.test.ts`.
  - "version says Dev is offline until the switch is flipped":
    `expect(await (await call("/v1/version")).json()).toEqual({ version: 1, devOnline: false })`.
  - "the owner can go online and back offline":
    - PUT `{online:true}` gives 200 with `{online:true}`, then version's `devOnline` is `true`.
    - PUT `{online:false}` sets it back to `false`.
  - "going online doesn't change the content version": `version` is the same number before and after the PUT.
  - "only the owner can flip it": PUT without a token gives 401, and `devOnline` stays `false`.
  - "a bad body is refused and changes nothing": `{online:"yes"}`, `{}` and the raw text `nope` each give 400, and
    `devOnline` stays `false`.
- [ ] **Step 2: Update the old test.** In `backend/test/version.test.ts`, change the expected body of "version
  starts at 1" to `{ version: 1, devOnline: false }`.
- [ ] **Step 3: Run them.**
  - Run: `npm test` in `backend/`.
  - Expected: the new tests and the version test FAIL.
- [ ] **Step 4: Implement.**
  - Add `readDevOnline(db): Promise<boolean>`, which reads `meta` key `dev_online` and is true only when the value is
    `"1"`.
  - Have `GET /v1/version` return `devOnline` alongside `version`. Read both in one `env.DB.batch`.
  - Add `route("PUT", "/v1/presence", ...)`:
    1. call `denyUnlessOwner`;
    2. read the body with `readJson`, and send 400 unless `typeof online === "boolean"`;
    3. run `INSERT INTO meta (key, value) VALUES ('dev_online', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`;
    4. return `json({ online })`.
- [ ] **Step 5: Run the checks.**
  - Run: `npm test` and `npx tsc --noEmit` in `backend/`.
  - Expected: all pass.

### Task 3: The backend's live line

**Files:**
- Create: `backend/src/presence.ts`
- Modify: `backend/src/index.ts`, `backend/wrangler.jsonc`
- Test: `backend/test/presence-live.test.ts`

**Interfaces:**
- Consumes: Task 2's `readDevOnline` and `PUT /v1/presence`.
- Produces:
  - `export class PresenceLine extends DurableObject<Env>` in `presence.ts`, re-exported from `index.ts`;
  - in `wrangler.jsonc`, the binding `PRESENCE`: `"durable_objects": { "bindings": [{ "name": "PRESENCE", "class_name": "PresenceLine" }] }`;
  - also in `wrangler.jsonc`: `"migrations": [{ "tag": "v1", "new_sqlite_classes": ["PresenceLine"] }]`;
  - `Env.PRESENCE: DurableObjectNamespace<PresenceLine>`. There is one object, `idFromName("dev")`.
- `GET /v1/presence/live`:
  - without `Upgrade: websocket` it answers 426 `{ error: "upgrade_required" }`;
  - with it, the Worker reads `readDevOnline` and forwards the request to the object, carrying the header
    `X-Dev-Online: 1|0`.
- The object:
  1. `acceptWebSocket(server)` (hibernation API);
  2. immediately sends `{"online":true|false}`;
  3. returns 101.
- `async broadcast(online: boolean): Promise<void>` sends `{"online":...}` to every `ctx.getWebSockets()`, ignoring
  any socket that throws.
- The constructor sets `ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"))`.
- `webSocketMessage` ignores anything else. `webSocketClose` closes its end.
- `PUT /v1/presence` calls `broadcast` after saving, inside try/catch. A failed broadcast still returns 200.

- [ ] **Step 1: Write the failing tests.** Open with
  `call("/v1/presence/live", { headers: { Upgrade: "websocket" } })`, then `res.webSocket!.accept()` and collect
  messages.
  - "a plain request is told to upgrade": the answer is 426.
  - "the line sends the current status as soon as it opens": the first message is `{"online":false}`. After a PUT of
    `true`, a newly opened line's first message is `{"online":true}`.
  - "a flip reaches every open line": open two lines, PUT `{online:true}`, and both receive `{"online":true}`.
  - "ping gets pong": send `"ping"` and receive `"pong"`.
- [ ] **Step 2: Run them.**
  - Run: `npm test` in `backend/`.
  - Expected: FAIL (404 for `/v1/presence/live`).
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run the checks.**
  - Run: `npm test` and `npx tsc --noEmit` in `backend/`.
  - Expected: all pass.

### Task 4: Dev's presence API

**Files:**
- Modify: `dev/src/api.ts`, `dev/src/localApi.ts`, `dev/src/__tests__/fakes.ts`
- Test: `dev/src/__tests__/api.test.ts`, `dev/src/__tests__/localApi.test.ts`

**Interfaces:**
- Consumes: the Task 2 routes.
- Produces:
  - `api.getPresence(): Promise<boolean>` reads `devOnline` from `GET /v1/version`. A missing or non-boolean value
    counts as `false`.
  - `api.setPresence(online: boolean): Promise<boolean>` sends the authed `PUT /v1/presence` and returns the saved
    `online`.
  - `localApi`: the same pair, stored in the local KV under `presence`, defaulting to `false`.
  - The fakes get `getPresence: jest.fn()` and `setPresence: jest.fn()`.

- [ ] **Step 1: Write the failing tests.**
  - In `api.test.ts`, following the file's existing fake-fetch pattern:
    - "getPresence reads devOnline from the version check": the fake answers `{version:3, devOnline:true}`, so the
      result is `true`.
    - "getPresence treats an older backend as offline": with `{version:3}`, the result is `false`.
    - "setPresence sends the owner's switch": the method is `PUT`, the path is `/v1/presence`, the body is
      `{"online":true}`, the bearer header is present, and the result is `true`.
  - In `localApi.test.ts`, "presence starts offline and remembers the switch": first `false`; after
    `setPresence(true)`, `getPresence()` gives `true`.
- [ ] **Step 2: Run them.**
  - Run: `npx jest src/__tests__/api.test.ts src/__tests__/localApi.test.ts` in `dev/`.
  - Expected: FAIL (not a function).
- [ ] **Step 3: Implement** the two methods in `api.ts` and in `localApi.ts`, and add them to the fakes.
- [ ] **Step 4: Run the checks.**
  - Run: the same Jest command, then `npx tsc --noEmit`.
  - Expected: all pass.

### Task 5: Dev's Online/Offline switch

**Files:**
- Create: `dev/src/components/PresenceSwitch.tsx`
- Modify: `dev/app/index.tsx`
- Test: `dev/src/__tests__/PresenceSwitch.test.tsx`

**Interfaces:**
- Consumes:
  - `useSession().api.getPresence` and `useSession().api.setPresence`;
  - the `t.online` and `t.accent` tokens.
- Produces: `PresenceSwitch()`, with no props. Its testIDs:

  | testID | What it is |
  |---|---|
  | `presence-switch` | the Pressable; `accessibilityRole="switch"`, `accessibilityLabel="Dev online"`, `accessibilityState={{ checked, disabled }}` |
  | `presence-error` | the "Couldn't save that." text |

**Look**
- The pill is 112×30. OFFLINE sits on the left half and ONLINE on the right, using `type.label` at fontSize 9.
- A knob (24 px, `t.surface`) slides over the chosen side. The unchosen label stays visible on the track.
- The track's tint cross-fades between `t.accent` (offline) and `t.online` (online). Use two absolutely filled layers
  with animated opacity, which stays on the native driver.
- Label colours: the chosen side's label is under the knob and hidden; the visible label is `#FFFFFF` on the tinted
  track.
- While online, a 6 px `t.online` dot on the knob breathes. That's an `Animated.loop` of opacity 1 → 0.35 → 1 over
  2 s, and it stops when offline.
- The slide uses `motion.base` and `motion.ease`.
- In Home's top bar the switch goes left of `DayNightSwitch`, in a row with `gap: spacing.sm`.

- [ ] **Step 1: Write the failing tests.** Render inside the provider used by the existing `DayNightSwitch.test.tsx`,
  with a fake api from `fakes.ts`.
  - "shows the stored state when it opens": `getPresence` resolves `true`, so `checked` becomes `true`.
  - "stays disabled when the state can't be read": `getPresence` rejects, so `disabled` is `true`, and pressing calls
    nothing.
  - "flipping saves straight away": resolve `false`, press, and expect `setPresence` called with `true` and `checked`
    `true`.
  - "a failed save slides back and says so": `setPresence` rejects, so `checked` goes back to `false` and
    `presence-error` reads "Couldn't save that."
  - "a second tap during a save is ignored": `setPresence` returns a pending promise; press twice, and
    `setPresence` is called once.
- [ ] **Step 2: Run them.**
  - Run: `npx jest src/__tests__/PresenceSwitch.test.tsx`.
  - Expected: FAIL (module not found).
- [ ] **Step 3: Implement.**
  - Write `PresenceSwitch` as above. Load once on mount, using an `alive` ref against unmount.
  - Use an optimistic flip, keep an in-flight ref, and revert on failure.
  - The error clears on the next successful save.
  - Place it in `dev/app/index.tsx`.
- [ ] **Step 4: Run the checks.**
  - Run: `npx jest` and `npx tsc --noEmit` in `dev/`.
  - Expected: all pass. If a Home test counts the top-bar children, update it to include the switch.

### Task 6: E-Laag learns the status from the check-in

**Files:**
- Create: `mobile/src/data/presence.tsx`
- Modify:
  - `mobile/src/services/places.ts`
  - `mobile/src/data/places.tsx`
  - `mobile/src/data/updates.tsx`
  - `mobile/app/_layout.tsx`
  - `mobile/test/withPlaces.tsx`
  - and every fake `fetchVersion` or `checkVersion` (in `src/data/__tests__/places.test.tsx`,
    `src/data/__tests__/updates.test.tsx` and `src/services/__tests__/places.test.ts`).
- Test: `mobile/src/data/__tests__/presence.test.tsx`, plus the three files above.

**Interfaces:**
- Produces:
  - in `services/places.ts`, `export type VersionCheck = { version: number; devOnline: boolean | null }`;
  - `fetchVersion(...)` returns `Promise<VersionCheck>`, where `devOnline` is `null` unless the body's `devOnline` is
    a boolean;
  - `PlaceFetchers.fetchVersion(): Promise<VersionCheck>`;
  - `checkVersion(): Promise<VersionCheck | null>`.
- In `data/presence.tsx`:
  - `PresenceProvider({ children, openLine? })`;
  - `useDevOnline(): boolean | null`, which is `null` at launch and without the provider;
  - `usePresenceNote(): (online: boolean | null) => void`.
  - The `openLine` parameter is filled in Task 7.
- `UpdatesProvider` calls the note with `v.devOnline` after each check that reaches the backend.
- In `_layout.tsx`, `PresenceProvider` wraps `UpdatesProvider`.

- [ ] **Step 1: Write the failing tests.**
  - In `services/__tests__/places.test.ts`:
    - "fetchVersion reads whether Dev is online": `{version:4, devOnline:true}` gives
      `{version:4, devOnline:true}`.
    - "an older backend leaves it unknown": `{version:4}` gives `devOnline: null`.
  - In `data/__tests__/updates.test.tsx`, wrapped in `PresenceProvider`:
    - "Dev's status is unknown until a check reaches the backend": it's `null` before, and `true` after a check that
      returns `devOnline:true`.
    - "an offline open leaves it unknown": with the network `"none"`, it stays `null`.
    - "a later check can flip it": `true`, then a check returning `false` gives `false`.
- [ ] **Step 2: Run them.**
  - Run: `npx jest src/services src/data` in `mobile/`.
  - Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Change the types above.
  - `applyUpdate` uses `.version`.
  - Write the provider. The note sets state.
  - Update the fakes to return `{ version: n, devOnline: null }`.
- [ ] **Step 4: Run the checks.**
  - Run: `npx jest` and `npx tsc --noEmit` in `mobile/`.
  - Expected: all pass.

### Task 7: E-Laag's live line

**Files:**
- Create: `mobile/src/data/liveLine.ts`
- Modify: `mobile/src/data/presence.tsx`
- Test: `mobile/src/data/__tests__/liveLine.test.ts`, `mobile/src/data/__tests__/presence.test.tsx`

**Interfaces:**
- Consumes: the Task 3 endpoint `${API_URL}/v1/presence/live`, with `https` changed to `wss`; and
  `useFocusEffect` from expo-router.
- Produces, in `liveLine.ts`:
  - `export const LIVE = { pingMs: 30_000, graceMs: 2_000, backoffMs: [1000, 2000, 4000, 8000, 16000, 32000, 60000] }`;
  - `export type LineDeps = { connect(url: string): WebSocketLike; getNetwork(): Promise<"none" | "wifi" | "cellular">; watchNetwork(cb: (k) => void): () => void; setTimeout; clearTimeout }`;
  - `export function startLine(onStatus: (online: boolean) => void, deps: LineDeps): () => void`. It opens, pings,
    reconnects on the slowing waits, and returns a stop function that closes and cancels everything.
- Produces, in `presence.tsx`:
  - `useLiveDevStatus(): void`, which screens call;
  - while the screen is focused and the app is active, it holds one reference on the shared line;
  - the provider opens the line when references go from 0 to 1, and closes it `graceMs` after they reach 0.

- [ ] **Step 1: Write the failing tests** for `startLine`, with a fake socket and fake timers.
  - "passes each status it hears": a message `{"online":true}` gives `onStatus(true)`. Junk messages and `"pong"` are
    ignored.
  - "pings every 30 seconds while open".
  - "reconnects on the slowing waits": the closes after 1000 ms, then 2000, then 4000 opens; the waits never go above
    60000; a message resets the waits to 1000.
  - "waits for the network instead of retrying with no internet": with `getNetwork` returning `"none"`, nothing
    connects until `watchNetwork` reports a network.
  - "stop closes the line and cancels any pending retry".
- [ ] **Step 2: Write the failing tests** for the provider in `presence.test.tsx`.
  - "one line for Home and Report together": two `useLiveDevStatus` users mean one `openLine`.
  - "the line stays through a quick Home → Report move": unmount the first user and mount a second within 2 s, and
    there's no second open.
  - "the line closes 2 s after the last screen leaves".
  - "the line closes when the app goes to the background and reopens when it's back".
  - "the line's news updates useDevOnline".
- [ ] **Step 3: Run them.**
  - Run: `npx jest src/data` in `mobile/`.
  - Expected: FAIL.
- [ ] **Step 4: Implement.**
  - The real deps are the global `WebSocket` and the `expo-network` functions `getNetworkStateAsync` and
    `addNetworkStateListener`, loaded lazily inside a try, as `updates.tsx` does.
  - Call `useLiveDevStatus()` in `app/index.tsx` and `app/report.tsx`.
- [ ] **Step 5: Run the checks.**
  - Run: `npx jest` and `npx tsc --noEmit` in `mobile/`.
  - Expected: all pass. Screen tests mock `expo-router` per file; where `useFocusEffect` is missing from a mock, add
    it as a no-op.

### Task 8: The dot and balloon on Home

**Files:**
- Create: `mobile/src/components/home/DevOnlineBadge.tsx`
- Modify: `mobile/app/index.tsx`
- Test: `mobile/src/components/home/__tests__/DevOnlineBadge.test.tsx`

**Interfaces:**
- Consumes: `useDevOnline()` from `data/presence.tsx`, the `t.online` token and `t.background`.
- Produces: `DevOnlineBadge({ ready }: { ready: boolean })`. It renders over the headset icon's wrapper, which becomes
  `position: "relative"`.
  - `dev-online-dot` is the dot.
    - It's 10 px of `t.online` with a 2 px `t.background` border, at `right: -2, bottom: -2`.
    - It pops in with a scale of 0 → 1 and a little overshoot.
    - It's a Pressable with `hitSlop={6}` and `accessibilityLabel="Dev is online"`, which replays the balloon.
  - `dev-online-balloon` is the balloon.
    - It sits below the icon, right-aligned to it, with a small upward tail.
    - Its background is `t.surface` with a `t.border` hairline, and its text is "Dev is online!" in `type.body`
      fontSize 13 with the `t.text` colour.
    - It fades and lifts in (opacity 0 → 1, translateY 4 → 0), holds for `BALLOON_MS = 3000`, then fades out.
  - Nothing renders while `!ready` or while `useDevOnline() !== true`.
  - The balloon pops when `ready && online` first becomes true, and again on each change from not-`true` to `true`.

- [ ] **Step 1: Write the failing tests.** Mock `useDevOnline` per test and use `mobile/test/fakeTiming.ts` for timing.
  - "shows nothing while Dev is offline or unknown": with `false` or `null`, there's no dot and no balloon.
  - "waits for Home's intro": with `ready=false` and online, nothing shows; after a rerender with `ready=true`, the
    dot and balloon show.
  - "the balloon says Dev is online and goes away by itself": the text is "Dev is online!". After 3000 ms plus the
    fade it's gone, and the dot remains.
  - "tapping the dot brings the balloon back".
  - "comes back when Dev comes online again, not on every check": go `true` → `true` (rerender), and the balloon pops
    only once. Then `false` → `true`, and it pops again.
- [ ] **Step 2: Run them.**
  - Run: `npx jest src/components/home/__tests__/DevOnlineBadge.test.tsx`.
  - Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the badge, and render `<DevOnlineBadge ready={introSettled} />` next to the headset
  `Pressable` in `app/index.tsx`.
- [ ] **Step 4: Run the checks.**
  - Run: `npx jest` and `npx tsc --noEmit` in `mobile/`.
  - Expected: all pass, including Home's choreography tests, unchanged.

### Task 9: The status line on the Report screen

**Files:**
- Create: `mobile/src/components/DevStatusLine.tsx`
- Modify: `mobile/app/report.tsx`
- Test: `mobile/src/__tests__/DevStatusLine.test.tsx`

**Interfaces:**
- Consumes: `useDevOnline()` from `data/presence.tsx`.
- Produces: `DevStatusLine()`, rendered under the "Contact Dev" title with `marginTop: 10`.
  - The `dev-status` row holds an 8 px dot and the text, in `type.body` fontSize 14 and `t.textSecondary`.
  - When `true`: a `t.online` dot and "Dev is online!".
  - When `false`: a `t.accent` dot and "Dev is offline, but you can still send your report and concerns!".
  - When `null`: renders nothing.

- [ ] **Step 1: Write the failing tests**, one per state, asserting the exact copy and that `null` gives no
  `dev-status`.
- [ ] **Step 2: Run them.**
  - Run: `npx jest src/__tests__/DevStatusLine.test.tsx`.
  - Expected: FAIL.
- [ ] **Step 3: Implement** the component and place it in `report.tsx`.
- [ ] **Step 4: Run the checks.**
  - Run: `npx jest` and `npx tsc --noEmit` in `mobile/`.
  - Expected: all pass.

## Finish

**Checks**
- Run every suite and typecheck:
  - `npm test` in `shared/` and `backend/`;
  - `npx jest` in `dev/` and `mobile/`;
  - `npx tsc --noEmit` in all four.
- Expected: all green.

**Emulator check**
1. Point both apps at a local `wrangler dev` Worker. The live Worker and the owner's switch are never touched.
2. Flip the switch and screenshot it in both themes.
3. In E-Laag, check the dot and balloon on Home and the line on Report. Flip the switch and confirm E-Laag changes
   within about a second.

**Wrap-up**
- Ask the owner before `npx wrangler deploy`.
- Don't commit until the owner asks.
