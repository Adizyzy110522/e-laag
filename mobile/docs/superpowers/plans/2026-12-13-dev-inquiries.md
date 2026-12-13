# Dev Inquiries (message sheet, archive, delete) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Inquiries screen in E-laag: Dev becomes an inbox:
- short rows that open into a message sheet;
- tabs Inbox · Archived, where Archive replaces Done;
- permanent delete, backed by a new owner-only route on the backend.

**Architecture:**
- **Backend:** gains `DELETE /v1/inquiries/:id`.
- **Dev's `Api`:** gains `deleteInquiry`, in both the remote and the local version.
- **New component:** `InquirySheet` shows one inquiry in a sheet that slides up.
- **`dev/app/inquiries.tsx`:** keeps loading and saving. It renders the tabs and rows, and opens the
  sheet.

"Archived" is `done: true` on the wire and in the stored data, so there is no migration.

**Tech Stack:**
- Expo SDK 58 / React Native.
- Built-in `Animated` (native driver), plus `PanResponder` for the swipe-down.
- Jest with @testing-library/react-native 14. In version 14, `render` and `fireEvent` are async;
  await them.
- Cloudflare Worker with vitest (`cloudflare:workers`).

**Spec:** `mobile/docs/superpowers/specs/2026-12-13-dev-inquiries-design.md`

## Global Constraints

- **Colours:** from `useTheme()`.
- **Type:** `type.*` presets. Labels and buttons uppercase and tracked.
- **Motion:** built-in `Animated` with `useNativeDriver: true` and `motion.ease`. No Reanimated.
- **Data:** no D1 migration. The `done` field keeps its name everywhere.
- **Test locations:** Jest tests in `dev/src/__tests__/`, never under `dev/app/`. Backend tests in
  `backend/test/`.
- **Commits:** none until the owner asks, and never with an attribution or co-author line.
- **Backend deploy:** only with the owner's explicit OK, asked at the end.
- **Copy:**
  - Tabs: `INBOX` (with its count when > 0, e.g. `INBOX 3`) and `ARCHIVED`.
  - Buttons: `ARCHIVE`, `MOVE TO INBOX`, `DELETE`.
  - Confirm dialog: title `Delete this inquiry?`, text `This can't be undone.`, buttons `Cancel` and
    `Delete` (destructive).
  - Errors: `Couldn't save that. Try again.` and `Couldn't delete that. Try again.`
  - Empty tab: `Nothing here.`
  - Empty sender: `Someone`.
  - About line: `About: <place name> →`.
  - Header label: `<KIND> · FROM E-LAAG` or `<KIND> · FROM OVERSEER`.

## Review Focus

1. **Delete of an inquiry already deleted elsewhere (404):** it counts as success. The item stays
   gone, with no error. Test in Task 2.
2. **Archive or delete while offline / the server fails:** the item returns to its tab and the error
   copy shows. Test in Task 4.
3. **The place it's about has since been deleted:** no About line, and no crash. Test in Task 3.
4. **A very long message (2000 characters):** the sheet scrolls, and the buttons stay reachable. Test
   in Task 3: the message sits inside the sheet's ScrollView, with the buttons outside it.
5. **Cancel in the delete dialog:** nothing is deleted, and the sheet stays open. Test in Task 4.

---

### Task 1: Backend `DELETE /v1/inquiries/:id`

**Files:**
- Modify: `backend/src/index.ts`, next to `PUT /v1/inquiries/:id`
- Test: `backend/test/inquiries.test.ts`, new `describe("DELETE /v1/inquiries/:id")`

**Interfaces:**
- **Produces:** `DELETE /v1/inquiries/:id`.
  - Owner-only, via `denyUnlessOwner`.
  - Answers 200 `{ ok: true }` when a row was deleted, 404 `{ error: "not_found" }` when none
    matched, and 401 without the owner's token.

- [ ] **Step 1: Write the failing tests**
  - `it("deletes one inquiry for good")`:
    1. sign in;
    2. `send(report)` and take `inquiry.id`;
    3. `DELETE` with auth gives 200 and `{ ok: true }`;
    4. `GET /v1/inquiries` no longer contains that id.
  - `it("answers 404 and 401 where it should")`:
    - `DELETE /v1/inquiries/nope` with auth gives 404;
    - `DELETE` of a real id without auth gives 401, and the row still lists.
- [ ] **Step 2: Run** `cd backend && npm test -- inquiries`. Expected: the new tests FAIL (404 for an
  unknown route, or method not allowed).
- [ ] **Step 3: Implement the route.** Use `DELETE FROM inquiries WHERE id = ? RETURNING id` and
  `.first()`. Null gives 404. Add a one-line friendly comment.
- [ ] **Step 4: Run** `cd backend && npm test && npx tsc --noEmit`. Expected: all pass.

### Task 2: Dev data layer `deleteInquiry`

**Files:**
- Modify: `dev/src/api.ts` (the `Api` type and remote implementation)
- Modify: `dev/src/localApi.ts`
- Modify: `dev/src/__tests__/fakes.ts`: add `deleteInquiry: jest.fn()`
- Test: `dev/src/__tests__/api.test.ts`, `dev/src/__tests__/localApi.test.ts`

**Interfaces:**
- **Produces:** `Api.deleteInquiry(id: string): Promise<void>`.
  - **Remote:** `call("DELETE", "/v1/inquiries/<encoded id>", undefined, true)`. An `ApiError` with
    kind `"not_found"` resolves; other errors throw.
  - **Local:** removes it from the stored list.

- [ ] **Step 1: Write the failing tests**
  - In `api.test.ts`:
    - `it("deleteInquiry deletes that inquiry with the sign-in")`: url `${BASE}/v1/inquiries/inq-1`,
      method `DELETE`, the auth header present.
    - `it("deleteInquiry treats an already-deleted inquiry as done")`: `fakeFetch(404, { error:
      "not_found" })` resolves.
    - `it("deleteInquiry still fails on a server error")`: 500 rejects.
  - In `localApi.test.ts`:
    - `it("deletes an inquiry and remembers it")`: delete `list[0].id`. A fresh
      `createLocalApi(kv).listInquiries()` no longer has it, and its length is one less.
- [ ] **Step 2: Run** `cd dev && npx jest api localApi`. Expected: FAIL, `deleteInquiry is not a
  function`.
- [ ] **Step 3: Implement** both versions, and add the fake.
- [ ] **Step 4: Run** `cd dev && npx jest api localApi && npx tsc --noEmit`. Expected: pass.

### Task 3: `InquirySheet` component

**Files:**
- Create: `dev/src/components/InquirySheet.tsx`
- Test: `dev/src/__tests__/InquirySheet.test.tsx`

**Interfaces:**
- **Consumes:** `Inquiry` from `dev/src/api.ts`, `Place` from `shared/places`.
- **Produces:** the component:

  ```ts
  InquirySheet(props: {
    inquiry: Inquiry | null;          // null = closed
    place?: Place;                     // the place it's about, if it still exists
    onClose(): void;
    onArchive(i: Inquiry): void;      // also used for "move to inbox"; the screen flips done
    onDelete(i: Inquiry): void;       // the screen confirms
    onOpenPlace(p: Place): void;
  })
  ```

  - **Rendering:** a React Native `Modal` (`transparent`, `animationType="none"`,
    `onRequestClose={onClose}`).
  - **Backdrop:** a `Pressable` with testID `sheet-backdrop` that calls `onClose`.
  - **Sheet:** an `Animated.View` with testID `inquiry-sheet`. It slides up on open (`translateY`
    from its height to 0, `motion.base`, `motion.ease`, native driver).
  - **Swipe-down:** a `PanResponder` on the top grab handle (testID `sheet-handle`). A drag past
    120 px or a downward fling calls `onClose`; anything less springs back.
  - **Inside:**
    - `sheet-label`: `KIND · FROM E-LAAG/OVERSEER`;
    - `sheet-sender`: the name, or `Someone`;
    - `sheet-date`: `toLocaleString("en-US", { month: "long", day: "numeric", year: "numeric",
      hour: "numeric", minute: "2-digit" })`;
    - `sheet-place`: `About: <name> →`, only when `place` is given;
    - a divider;
    - `sheet-message`, inside a `ScrollView` with testID `sheet-scroll`;
    - outside the ScrollView: the buttons `sheet-archive` (label `ARCHIVE`, or `MOVE TO INBOX`
      when `done`) and `sheet-delete` (`DELETE`).
  - **Kind labels:** reuse the KIND label map, moved from `app/inquiries.tsx` into this file and
    exported as `INQUIRY_KIND_LABEL`.

- [ ] **Step 1: Write the failing tests** (`inq` is a sample inquiry, `done: false`, `name: "Ana"`):
  - `it("shows nothing when closed")`: with `inquiry={null}`, `queryByTestId("inquiry-sheet")` is
    null.
  - `it("reads like a message")`:
    - the label text is `PLACE UPDATE · FROM E-LAAG`;
    - the sender is `Ana`;
    - the message has the full text;
    - the date contains `2026`.
  - `it("an empty sender shows Someone")`.
  - `it("shows the place it's about and opens it")`: pressing `sheet-place` calls `onOpenPlace`
    with that place. With no `place`, `sheet-place` is absent (Review Focus 3).
  - `it("archive says MOVE TO INBOX when already archived")`, and pressing it calls `onArchive(inq)`.
  - `it("delete hands the inquiry to the screen")`: `onDelete(inq)`.
  - `it("tapping outside closes it")`: `sheet-backdrop` calls `onClose`.
  - `it("a long message scrolls while the buttons stay put")`:
    - with a 2000-character message, `sheet-message` has `sheet-scroll` as an ancestor (walk
      `.parent`);
    - `sheet-archive` doesn't (Review Focus 4).
- [ ] **Step 2: Run** `cd dev && npx jest InquirySheet`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `InquirySheet.tsx`.
- [ ] **Step 4: Run** `cd dev && npx jest InquirySheet && npx tsc --noEmit`. Expected: pass.

### Task 4: Inquiries screen: Inbox/Archived, rows, sheet, archive and delete flows

**Files:**
- Modify: `dev/app/inquiries.tsx`
- Test: `dev/src/__tests__/Inquiries.test.tsx`. Rewrite the tests that used `done-*` and
  `filter-done`/`filter-all`.

**Interfaces:**
- **Consumes:**
  - `InquirySheet` and `INQUIRY_KIND_LABEL` (Task 3);
  - `api.deleteInquiry` (Task 2);
  - the existing `api.setInquiryDone` and `api.listInquiries`.
- **Produces:** testIDs
  - `tab-inbox`, `tab-archived`;
  - `inquiry-row-<id>`;
  - `inquiry-error` (the existing ErrorText).

- [ ] **Step 1: Write the failing tests** (using the samples: inq-4 is done; the others are open):
  - `it("Inbox shows open inquiries as short rows, with a count")`:
    - 4 `inquiry-row-` items;
    - `tab-inbox` has the text `INBOX 4`;
    - a row shows the kind label and the sender;
    - the long message isn't rendered in full on the list (`numberOfLines` 1 on the preview Text).
  - `it("tapping a row opens it as a message")`: press `inquiry-row-inq-1`; `inquiry-sheet` shows
    with inq-1's full message.
  - `it("archive moves it to Archived and saves it")`:
    1. open inq-1 and press `sheet-archive`;
    2. `setInquiryDone("inq-1", true)` is called;
    3. the sheet is gone and the row has left Inbox;
    4. under `tab-archived`, `inquiry-row-inq-1` and `inquiry-row-inq-4` are present.
  - `it("move to inbox brings an archived one back")`: from the Archived tab, open inq-4 and press
    the button labelled `MOVE TO INBOX`; this calls `setInquiryDone("inq-4", false)`.
  - `it("a failed archive puts it back and says so")` (Review Focus 2): `setInquiryDone` rejects,
    the row is back in Inbox, and `Couldn't save that. Try again.` shows.
  - `it("delete asks first, then removes it for good")`:
    1. spy on `Alert.alert`;
    2. press `sheet-delete`;
    3. the spy was called with `"Delete this inquiry?"`, `"This can't be undone."` and buttons
       `Cancel` and `Delete` (style `destructive`);
    4. invoke the Delete button's `onPress`;
    5. `deleteInquiry("inq-1")` is called and the row is gone from every tab.
  - `it("cancelling delete keeps it")` (Review Focus 5): invoke Cancel; `deleteInquiry` is not
    called and the sheet is still open.
  - `it("a failed delete puts it back and says so")` (Review Focus 2): `deleteInquiry` rejects, the
    row returns, and `Couldn't delete that. Try again.` shows.
  - Keep, adapted:
    - "the place an inquiry is about opens its editor" goes through the sheet's `sheet-place`, and
      `router.push("/place/matalom-1")` is called after the sheet closes;
    - "an empty filter says so" becomes an empty Archived tab showing `Nothing here.`.
- [ ] **Step 2: Run** `cd dev && npx jest Inquiries`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - State: `tab: "inbox" | "archived"` and `openId: string | null`.
  - Archive and delete update the list optimistically, then restore it on failure. The flow matches
    today's `toggleDone`.
  - Delete uses `Alert.alert` with the Global Constraints copy.
  - Remove the per-card buttons and `FILTERS`.
- [ ] **Step 4: Run** `cd dev && npx jest && npx tsc --noEmit`. Expected: the whole suite passes. The
  Home badge test still passes, since the badge logic is untouched.

### Task 5: Emulator check, final review, deploy ask

- [ ] **Step 1: Emulator check.** Dev against Metro 8082. If a rebuild is needed, use
  `npx expo run:android --port 8082` after stopping Metro 8082. Check:
  - open a row: the sheet slides up;
  - swipe it down;
  - archive one and move it back;
  - delete flow up to the dialog, then Cancel. A real delete in remote mode needs the deployed route.
  - Take screenshots in night and day mode.
- [ ] **Step 2: Final whole-change review** (fresh reviewer, most capable model), with the Review
  Focus above.
- [ ] **Step 3: Ask the owner** for OK to deploy the Worker (`cd backend && npx wrangler deploy`).
  - Only after the OK: deploy, then check that `DELETE /v1/inquiries/x` without a token gives 401.
  - Until then, remote-mode delete answers 404. Dev treats that as success, so the inquiry would
    reappear on reload. Say so plainly to the owner.
