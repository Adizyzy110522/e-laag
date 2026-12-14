# Instant Content Updates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Content saved in Dev reaches E-Laag within a second or two, over the existing live line.

**Architecture:**
- The backend broadcasts `{"version": n}` on the PresenceLine Durable Object after each
  version-bumping write. Each line now opens with `{"online": b, "version": n}`.
- E-Laag's line passes versions to PresenceProvider, which forwards them to listeners.
- UpdatesProvider listens and runs `check(true)` when a heard version is newer than its content.

**Tech Stack:** Cloudflare Workers with Durable Objects (vitest pool-workers); Expo / React Native
(Jest, RNTL 14).

**Spec:** `mobile/docs/superpowers/specs/2026-12-14-instant-content-updates-design.md`

## Global Constraints

- Zero cost; no new services.
- A failed broadcast never fails a save.
- The user's Downloads settings are always respected (the change goes through `check`).
- Older E-Laag builds must keep working: the `online` field is unchanged.
- Native-driver `Animated` only, if any UI is touched (none planned). Comments are plain,
  friendly English.
- No commits until the owner asks. No deploy without the owner's OK.

## Review Focus

1. **Reconnect storm.** The open message carries the version, so a line that reconnects with
   nothing new must not trigger a check. Test: a heard version equal to the content version
   doesn't call `checkVersion`.
2. **No live line.** Versions arriving while no line is open is impossible, but listeners must
   unsubscribe when UpdatesProvider unmounts. Test: unmount, then a version arrives, and nothing
   throws.
3. **A write that changed nothing.** A PUT or DELETE for a missing id leaves the version alone and
   must not broadcast. Test: a backend DELETE for an unknown event, and the line hears nothing.
4. **Towns PUT** bumps the version without `bumpIfChanged`, so it needs a broadcast too. Test: a
   backend towns PUT, and the line hears the version.
5. **Junk on the line.** `{"version":"x"}` or a negative number is ignored. Test in liveLine.

---

### Task 1: Backend broadcasts the version

**Files:**
- Modify: `backend/src/presence.ts`
- Modify: `backend/src/index.ts`
- Test: `backend/test/presence-live.test.ts`

**Interfaces:**
- Produces, on the wire:
  - the open message `{"online":<bool>,"version":<int>}`
  - after each write, `{"version":<int>}`

- [ ] **Step 1: Write the failing tests** in `presence-live.test.ts`.
  - Update the open-message assertions to `{"online":false,"version":<current>}`, parsed as JSON.
  - New tests:
    - "an event save reaches every open line with the new version": POST an event, and the line
      hears `{"version": v}` where `v` equals the response's version.
    - "a towns save reaches the line".
    - "a delete that matched nothing says nothing": after 200 ms the line has heard only the
      open message.
- [ ] **Step 2: Run** `npm test -- presence-live`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - In `presence.ts`, add `PresenceLine.announce(version: number)`, which sends `{"version":n}` to
    every socket. The open message reads `X-Content-Version` as well.
  - In `index.ts`:
    - the live route sets `X-Content-Version` from `meta`;
    - add `announceVersion(env, v)` (try/catch with `console.error`);
    - call it after each version-bumping write whose version actually changed: places
      POST/PUT/DELETE, events POST/PUT/DELETE, and towns PUT. For DELETEs, compare the version
      before and after, or use `changes`.
- [ ] **Step 4: Run** `npm test` and `npx tsc --noEmit` in `backend/`. Expected: all pass.

### Task 2: E-Laag line passes versions on

**Files:**
- Modify: `mobile/src/data/liveLine.ts`
- Test: `mobile/src/data/__tests__/liveLine.test.ts`

**Interfaces:**
- Produces: `startLine(onStatus, deps, onDown?, onVersion?: (v: number) => void)`.

- [ ] **Step 1: Failing tests.**
  - "passes on each content version it hears": hearing `{"online":true,"version":49}` gives
    status true and version 49; hearing `{"version":50}` gives version 50 and no status.
  - "ignores a version that isn't a whole number ≥ 0": `{"version":"x"}` and `{"version":-1}`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Parse the message once, then call `onStatus` and/or `onVersion`.
- [ ] **Step 4: Run.** Expected: PASS.

### Task 3: Presence forwards versions, and Updates checks on a newer one

**Files:**
- Modify: `mobile/src/data/presence.tsx`
- Modify: `mobile/src/data/updates.tsx`
- Test: `mobile/src/data/__tests__/presence.test.tsx`
- Test: `mobile/src/data/__tests__/updates.test.tsx`

**Interfaces:**
- `OpenLine = (onStatus, onDown, onVersion: (v: number) => void) => () => void`.
- Export `useContentVersionListener(cb: (v: number) => void): void` from presence. It subscribes
  for the component's lifetime, and the latest `cb` is used.

- [ ] **Step 1: Failing tests.**
  - presence: "a version heard on the line reaches listeners".
  - updates (with a test harness that emits versions):
    - "a newer version on the line starts a check straight away";
    - "a version that isn't newer does nothing";
    - "a version heard after unmount does nothing".
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - In presence, a `Set` of listeners in a ref.
  - In updates, call `useContentVersionListener(v => { if (v > placesRef.current.version) void check(true); })`.
- [ ] **Step 4: Run** the full `npx jest` and `npx tsc --noEmit` in `mobile/`. Expected: all pass.

### Final

- [ ] Verify on the emulator against a local backend if practical. Otherwise run the unit tests
  and wait for the owner's deploy OK, then hide or unhide an event in Dev and watch E-Laag's
  banner.
- [ ] One fresh review of the whole change.
