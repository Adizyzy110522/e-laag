# Dev goes live (inquiries, photos, live backend) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Real inquiries from E-Laag to Dev, photo uploads to R2, Dev on the live backend, deployed.

**Architecture:** The existing Worker (`backend/src/index.ts`) gains inquiry routes (D1) and photo
routes (R2 binding `PHOTOS` → bucket `e-laag-photos`). Inquiry rules live in `shared/inquiries.ts`
for all three apps. Dev shrinks and uploads phone photos on Save, then saves the place with the
returned URLs. E-Laag's `sendReport` POSTs to the Worker.

**Tech Stack:**
- Cloudflare Workers, D1 and R2, tested with `@cloudflare/vitest-plugin`.
- Expo SDK 58: `expo-image-manipulator`, `expo/fetch` and `expo-file-system`.
- Jest + RNTL 14 for both apps.

**Spec:** `mobile/docs/superpowers/specs/2026-12-12-cloudflare-live-design.md`

## Global Constraints

- **Zero cost:** Cloudflare free plan only. The bucket is never public, and there are no R2 keys
  anywhere.
- **No secrets** in the repo or the apps. The owner's password is never typed into a terminal and
  never shown to Claude.
- **Approval:** remote migration, deploy and app rebuild each need the owner's explicit OK first.
- **Separation:** `mobile/` never imports `dev/` and vice versa. Both may import `shared/`.
- **Inquiry values:**
  - `source` is `main` or `overseer`;
  - `kind` is `new_place`, `place_update`, `app_bug` or `establishment_update`;
  - `name` is trimmed, 0 to 80 characters;
  - `message` is trimmed, 1 to 2000 characters;
  - `placeId` is optional, up to 100 characters.
- **Inquiry limits:** 5 sends per IP per hour, 500 per day in total, and the send log is kept for
  1 day.
- **Photo limits:** at most 2 MB, must start with `FF D8 FF`, key pattern
  `^\d{13}-[a-z0-9]{8}\.jpg$`.
  - Served with `Content-Type: image/jpeg` and
    `Cache-Control: public, max-age=31536000, immutable`.
- **Dev shrink:** long side at most 1600 px, JPEG quality 0.8.
- **Fixed copy:**
  - Dev: "Couldn't upload a photo. Check your connection and try again." Button text while
    uploading: `Uploading 1/3…`.
  - E-Laag 429: "You've sent a few reports already. Please try again in a little while."
- **Conventions:** colours from `useTheme()`; friendly plain-English comments; tests are never
  under `mobile/app/`.
- **Commits:** none unless the owner asks.

## Review Focus

1. **A place update that leaves `images` out, or sends the same list,** deletes no R2 photo.
   Task 3 has a test.
2. **A save that fails halfway through uploads:** the retry re-uploads only the photos that didn't
   make it. Task 4 has a test.
3. **Photo keys that aren't ours** (`../x`, `abc.png`, a picsum URL in `images`) get a 404 on GET
   and are never deleted. Task 3 has tests.
4. **An E-Laag report with an empty name** is accepted. A whitespace-only message is rejected.
   Tasks 1 and 5 have tests.
5. **The 6th inquiry in an hour from one IP** gets 429 with `retryAfter`, and another IP still gets
   through. Task 2 has a test.

---

### Task 1: Shared inquiry rules

**Files:**
- Create: `shared/inquiries.ts`
- Test: `shared/__tests__/inquiries.test.ts`

**Interfaces:**
- Produces:
  - `INQUIRY_SOURCES` (readonly tuple) and `INQUIRY_KINDS` (readonly tuple);
  - `type InquirySource`, `type InquiryKind`;
  - `type InquiryInput = { source; kind; name: string; message: string; placeId?: string }`;
  - `INQUIRY_NAME_MAX = 80`, `INQUIRY_MESSAGE_MAX = 2000`;
  - `validateInquiry(input: unknown): { ok: true; inquiry: InquiryInput } | { ok: false; errors: Record<string,string> }`.
    It trims `name` and `message` and drops an empty `placeId`.

- [ ] **Step 1: Write failing tests** in `inquiries.test.ts`:
  - accepts `{source:"main", kind:"app_bug", name:"", message:" Hi "}` and returns the message as
    `"Hi"` with name `""`;
  - rejects a whitespace-only message (`errors.message` set);
  - rejects an 81-character name and a 2001-character message;
  - rejects an unknown source or kind, and a non-object;
  - rejects a 101-character `placeId`; an empty `placeId` is dropped;
  - accepts `source:"overseer", kind:"establishment_update"`.
- [ ] **Step 2: Run** `cd shared && npm test`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `shared/inquiries.ts`.
- [ ] **Step 4: Run** `cd shared && npm test && npx tsc --noEmit`. Expected: all pass, types clean.

### Task 2: Backend inquiries

**Files:**
- Create: `backend/migrations/0003_inquiries.sql`
- Modify: `backend/src/index.ts`
- Test: `backend/test/inquiries.test.ts`; also extend `backend/test/schema.test.ts` if it lists
  tables.

**Interfaces:**
- Consumes: `validateInquiry` (Task 1).
- Produces these HTTP routes:
  - `POST /v1/inquiries`. Public. 201 `{inquiry}`, 400 `{error:"invalid", errors}` or
    `{error:"bad_request"}`, 429 `{error:"too_many", retryAfter}` plus a `Retry-After` header.
  - `GET /v1/inquiries`. Owner only. 200 `{inquiries: Inquiry[]}`, newest first, at most 500.
  - `PUT /v1/inquiries/:id`. Owner only. Body `{done:boolean}`. 200 `{inquiry}`, 400, 404.
  - The `Inquiry` JSON is `{id, source, kind, placeId?, name, message, sentAt: ISO string, done: boolean}`.
    It matches Dev's `Inquiry` type in `dev/src/api.ts`.
- **Tables:**
  - `inquiries(id TEXT PRIMARY KEY, source TEXT NOT NULL, kind TEXT NOT NULL, place_id TEXT, name TEXT NOT NULL, message TEXT NOT NULL, sent_at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0)`,
    with an index on `sent_at`;
  - `inquiry_sends(ip TEXT NOT NULL, at INTEGER NOT NULL)`, with indexes `(ip, at)` and `(at)`.
- **Id:** `inq-<sent_at>-<6 random a-z0-9>`.

- [ ] **Step 1: Write failing tests:**
  - a POST from `CF-Connecting-IP: 1.1.1.1` gets 201 and its body echoes the trimmed fields, with
    `done:false` and an ISO `sentAt`;
  - an invalid body gets 400 with `errors.message`, and non-JSON gets 400 `bad_request`;
  - 5 POSTs from one IP succeed and the 6th gets 429 with `retryAfter > 0` and a `Retry-After`
    header, while a POST from `2.2.2.2` still gets 201;
  - with 500 `inquiry_sends` rows inserted for today (directly through `env.DB`), the next POST gets
    429;
  - GET without a token gets 401; with a token, it returns the newest first;
  - PUT `{done:true}` gets 200 and the next GET shows `done:true`. PUT on an unknown id gets 404.
    PUT `{done:"yes"}` gets 400. PUT without a token gets 401.
  - Use the existing `signIn()` pattern from `places-write.test.ts`.
- [ ] **Step 2: Run** `cd backend && npm test`. Expected: the new tests FAIL with 404s.
- [ ] **Step 3: Implement** the migration and the three routes. The send limit copies the sign-in
  limit's single-statement claim:

  ```sql
  INSERT INTO inquiry_sends (ip, at) SELECT ?1, ?2
  WHERE (SELECT COUNT(*) FROM inquiry_sends WHERE ip = ?1 AND at > ?3) < 5
    AND (SELECT COUNT(*) FROM inquiry_sends WHERE at > ?4) < 500
  ```

  Here `?3` is now minus 1 hour, and `?4` is now minus 24 hours (a rolling day). Before the claim,
  delete rows older than 1 day, in the same batch.
- [ ] **Step 4: Run** `cd backend && npm test && npx tsc --noEmit`. Expected: all pass.

### Task 3: Backend photos

**Files:**
- Modify: `backend/wrangler.jsonc` (add `"r2_buckets": [{ "binding": "PHOTOS", "bucket_name": "e-laag-photos" }]`),
  `backend/src/index.ts` (`Env.PHOTOS: R2Bucket`), `backend/test/env.d.ts`
- Test: `backend/test/photos.test.ts`

**Interfaces:**
- Produces:
  - `POST /v1/photos`. Owner only. The raw body is the JPEG. Answers:
    - 201 `{url}` with `url = ${new URL(req.url).origin}/v1/photos/${key}`;
    - 401 without a token;
    - 413 `{error:"too_large"}` if the body is over 2 MB;
    - 400 `{error:"not_jpeg"}`.
  - `GET /v1/photos/:key`. Public. 200 with the bytes and the headers from Global Constraints.
    404 if the key doesn't match the pattern or isn't in R2.
  - Clean-up after a successful `PUT /v1/places/:id` or `DELETE /v1/places/:id`. Helper
    `ownPhotoKeys(urls: string[], origin: string): string[]` returns the keys of URLs that start
    with `${origin}/v1/photos/` and match the pattern. The update deletes keys that were in the old
    list and aren't in the new one; the delete removes all of the place's own keys.
    Wrap it in try/catch so it never fails the response.

- [ ] **Step 1: Write failing tests:**
  - an upload of `new Uint8Array([0xFF,0xD8,0xFF,0xE0,1,2,3])` with a token gets 201. Then a GET on
    the returned URL's path gets 200 with the same bytes, `image/jpeg` and the immutable
    cache header;
  - without a token, 401;
  - a PNG signature gets 400 `not_jpeg`;
  - a 2 MB + 1 byte body gets 413;
  - GET `/v1/photos/..%2Fx`, `/v1/photos/abc.png` and a well-formed key that was never uploaded all
    get 404.
  - **Clean-up**, using a place created through the API with images
    `[urlA, urlB, "https://picsum.photos/x"]`:
    - a PUT with images `[urlA, "https://picsum.photos/x"]` leaves `PHOTOS.get(keyB)` null and
      `keyA` present;
    - a PUT that leaves `images` out, and a PUT with the same list, delete nothing;
    - a DELETE of the place removes `keyA`.
- [ ] **Step 2: Run** `cd backend && npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** The key is `${Date.now()}-${8 random a-z0-9}.jpg`. Check size from the
  read `ArrayBuffer`'s `byteLength`, not from the header alone. For clean-up, the PUT and DELETE
  handlers read the old `data` row before the batch. PUT already reads it when `images` is missing;
  now it reads it always.
- [ ] **Step 4: Run** `cd backend && npm test && npx tsc --noEmit`. Expected: all pass.

### Task 4: Dev live — inquiries, photo upload on save

**Files:**
- Modify:
  - `dev/src/api.ts`: real `listInquiries` and `setInquiryDone`; new `uploadPhoto`;
  - `dev/src/config.ts`: `DATA_MODE = "live"`;
  - `dev/src/localApi.ts`: `uploadPhoto` returns the same uri, so local mode keeps working;
  - `dev/app/place/[id].tsx`: upload before saving;
  - `dev/src/__tests__/fakes.ts`;
  - `dev/jest.setup.js`: mock `expo-image-manipulator` and `expo/fetch`.
- Create: `dev/src/upload.ts`
- Test: `dev/src/__tests__/api.test.ts` (extend), `dev/src/__tests__/upload.test.ts`,
  `dev/src/__tests__/Editor.test.tsx` (extend)
- Install: `cd dev && npx expo install expo-image-manipulator`. Read the v58 docs for its API
  first: `ImageManipulator.manipulate(uri).resize(...).renderAsync()` then
  `saveAsync({ compress: 0.8, format: SaveFormat.JPEG })`.

**Interfaces:**
- Consumes the Task 2 and Task 3 routes.
- Produces:
  - `api.listInquiries(): Promise<Inquiry[]>` (GET, auth);
  - `api.setInquiryDone(id: string, done: boolean): Promise<void>` (PUT, auth);
  - `api.uploadPhoto(uri: string): Promise<string>` returns the https URL. Live: read the file bytes
    with `new File(uri).bytes()`, then POST them as `image/jpeg` with auth through the injected
    fetch (the app passes `expo/fetch`). A 413 or `not_jpeg` answer maps to `ApiError("invalid")`.
  - `shrinkPhoto(uri: string): Promise<string>` in `upload.ts`: long side at most 1600 px (resize
    only when larger, keeping the aspect ratio), JPEG 0.8. Returns the new file uri.
  - `uploadAll(images: string[], upload: (uri) => Promise<string>, done: Map<string,string>, onProgress: (n, total) => void): Promise<string[]>`
    in `upload.ts`. It replaces every non-`https://` entry, in order. Uris already in `done` are
    reused; new results are added to `done`. Progress counts only the photos that need uploading.

- [ ] **Step 1: Write failing tests:**
  - **api:** `listInquiries` GETs `/v1/inquiries` with a Bearer token and returns the list.
    `setInquiryDone("inq-1", true)` PUTs `{done:true}` to `/v1/inquiries/inq-1`. `uploadPhoto`
    POSTs with `Content-Type: image/jpeg` and returns `url`, and a 401 throws `unauthorized`.
  - **upload:** `uploadAll(["https://a", "file:///p1.jpg", "file:///p2.jpg"], …)` returns
    `["https://a", url1, url2]` with progress `(1,2)` then `(2,2)`. If the upload of p2 rejects,
    it throws, and a second call with the same `done` map uploads only p2.
  - **Editor:** a new place with photo `file:///p1.jpg` → Save → the fake `uploadPhoto` is called
    once → `createPlace` gets `images: [uploadedUrl]`.
    - When `uploadPhoto` rejects, the error text "Couldn't upload a photo. Check your connection
      and try again." shows and `createPlace` isn't called.
    - The Save button reads `Uploading 1/1…` while the upload is pending.
- [ ] **Step 2: Run** `cd dev && npx jest`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - In the editor, keep the `done` map in a `useRef(new Map())`.
  - `save()` runs `shrinkPhoto` and then `api.uploadPhoto` for each phone photo through `uploadAll`,
    then saves with the returned list.
  - `saving` covers the uploads, so phone Back waits as it does today.
  - Remove the `checkPhotos` comment that says "comes with the backend", but keep the guard.
  - `session.tsx` passes `expo/fetch`'s `fetch` to `createApi`.
- [ ] **Step 4: Run** `cd dev && npx jest && npx tsc --noEmit`. Expected: all pass.
  `cd mobile && npx jest src/__tests__/noDevImports.test.ts` still passes.

### Task 5: E-Laag sends real reports

**Files:**
- Create: `mobile/src/services/api.ts`
  (`export const API_URL = "https://e-laag-api.zyrell-baculi3.workers.dev";`)
- Modify: `mobile/src/services/reports.ts`, and `mobile/app/report.tsx` for the 429 message only.
- Test: `mobile/src/services/__tests__/reports.test.ts`, and extend
  `mobile/src/__tests__/ReportScreen.test.tsx` if it mocks `sendReport`.

**Interfaces:**
- Consumes the `POST /v1/inquiries` route from Task 2. `shared/inquiries.ts` types are optional:
  `ReportType` is already a subset of `InquiryKind`.
- Produces:
  - `sendReport(report: Report, doFetch = fetch): Promise<void>`. It POSTs
    `{source:"main", kind: report.type, name, message, placeId?}` as JSON and resolves on 201.
  - It throws `ReportError("too_many")` on 429 and `ReportError("failed")` on anything else or on a
    network error.
  - `class ReportError extends Error { kind: "too_many" | "failed" }`.

- [ ] **Step 1: Write failing tests** with a fake fetch:
  - the right URL, method, headers and body (`source:"main"`, `kind:"place_update"`, `placeId`
    kept);
  - a 201 resolves;
  - a 429 rejects with kind `too_many`;
  - a 500 and a thrown fetch reject with kind `failed`;
  - the Report screen shows the 429 copy when `sendReport` rejects with `too_many`.
- [ ] **Step 2: Run** `cd mobile && npx jest src/services src/__tests__/ReportScreen.test.tsx`.
  Expected: FAIL.
- [ ] **Step 3: Implement.** Remove the simulated delay and the `console.log`.
- [ ] **Step 4: Run** `cd mobile && npx jest && npx tsc --noEmit`. Expected: all pass.

### Task 6: Deploy and walk through (owner approves each outside step)

- [ ] **Step 1: Ask the owner** to approve: apply `0003_inquiries.sql` to the remote D1 and deploy
  the Worker.
- [ ] **Step 2:** `cd backend && npx wrangler d1 migrations apply e-laag --remote`. Expected:
  `0003_inquiries.sql` applied.
- [ ] **Step 3:** `npx wrangler deploy`. Expected: the bindings list shows `env.DB` and
  `env.PHOTOS (e-laag-photos)`.
- [ ] **Step 4: Smoke test with curl:**
  - POST `/v1/inquiries` with a test body (`source:"main"`, `kind:"app_bug"`, message
    "Test from deploy check") gets 201;
  - `GET /v1/inquiries` with no token gets 401;
  - `POST /v1/photos` with no token gets 401;
  - `GET /v1/photos/0000000000000-aaaaaaaa.jpg` gets 404.
- [ ] **Step 5:** Rebuild Dev on the emulator with `npx expo run:android --port 8082`, because
  `expo-image-manipulator` is a native module. The owner signs in.
- [ ] **Step 6: Walkthrough:**
  - add a place with a camera photo → Save shows uploading → reopen the place and the photo loads
    from the backend URL;
  - remove that photo and save, then check the R2 object is gone
    (`npx wrangler r2 object get e-laag-photos/<key> --remote` fails);
  - send a report from E-Laag on the emulator → it appears in Dev's Inquiries → mark it done;
  - delete the test place and mark the deploy-check inquiry done.
- [ ] **Step 7:** Report to the owner with screenshots, rulings and deferred minors.
