# E-laag: Dev goes live — inquiries, photo uploads, live backend

Approved by the owner on 2026-12-12 ("separate bucket, go ahead").

## Why

Dev was built phone-only so the owner could shape it first. Now the changes they make need to
reach everyone: places and photos saved through the Cloudflare backend, and real inquiries
arriving from E-Laag (and later Overseer).

## Goals

1. **Real inquiries.**
   - E-Laag's existing report form really sends.
   - Dev lists the inquiries and can mark each one done or reopen it.
2. **Photos online.** Dev uploads photos to R2. The backend serves them to anyone.
3. **Dev on the live backend.** It signs in with the owner's password, as the first Dev version did.
4. **Deployed.** The backend runs the new amenity keys, inquiries and photos.

## Non-goals

- E-Laag reading places from the backend. That is Step 2 and stays separate.
- Offline queueing of reports in E-Laag. A failed send keeps today's "Couldn't send" message.
- Moving phone-only test data to the backend. Local mode's places and photos stay on the phone,
  as already agreed.
- Building Overseer. The inquiry route accepts `source: "overseer"` so Overseer can use it later.

## Anti-goals

- **Any cost.** Everything stays inside Cloudflare's free allowances. The account has a card on
  file, so going over would bill. That is why there are size and rate limits below.
- **A public bucket.** The bucket is never public, and Dev never holds an R2 key.
- **Touching the portfolio.** The `cazmirecreates` bucket stays out of reach of anything here.
- **Secrets in the repo or the apps.** None, as before.

## Constraints

- **Cloudflare free plan.**
  - R2: 10 GB stored, 1M writes and 10M reads a month, shared with the portfolio.
  - D1 and Workers: free limits.
- **Bucket.** `e-laag-photos` was created 2026-12-12 with location hint APAC. It is a separate
  bucket, which was the owner's choice.
- **Approval for outside actions.** The owner approves each one: database migration, deploy.
- **Separation.** E-Laag must not import `dev/`, and Dev must not import `mobile/`.
  `shared/` is fine for both.

## Approaches considered

1. **(Chosen) The Worker handles both ways.**
   - Dev uploads the photo bytes to the Worker with its owner token.
   - The Worker writes them to R2 through a binding, and serves them back on a public GET route.
   - Pros: the bucket stays private; one sign-in covers everything; there are no R2 keys anywhere.
2. **Public bucket link (r2.dev).** Rate-limited, and Cloudflare marks it as not for production.
   It would also make the bucket public.
3. **Pre-signed upload links.** These need an R2 API key stored as a Worker secret, plus extra
   moving parts, for no gain at this size.
4. **Photos in D1.** Rows have size limits and D1 storage is small. Rejected.

For the bucket, the owner chose a separate bucket in the existing account over a folder inside
`cazmirecreates`. That keeps the portfolio out of the Worker's reach.

## Design

### Backend (`backend/`)

**Inquiries.** New migration `0003_inquiries.sql`.

- **Tables:**
  - `inquiries(id TEXT PK, source TEXT, kind TEXT, place_id TEXT NULL, name TEXT, message TEXT,
    sent_at INTEGER, done INTEGER NOT NULL DEFAULT 0)`, with an index on `sent_at`.
  - `inquiry_sends(ip TEXT, at INTEGER)`, with indexes like `login_attempts`. It is used only for
    the rate limit and keeps the IP apart from the message.
- **`POST /v1/inquiries`**, public. Body: `{source, kind, name, message, placeId?}`.
  - `source` is `main` or `overseer`.
  - `kind` is `new_place`, `place_update`, `app_bug` or `establishment_update`.
  - `name` is trimmed and may be empty, up to 80 characters.
  - `message` is trimmed, 1 to 2000 characters.
  - `placeId` is optional, up to 100 characters.
  - The server sets `id` and `sentAt`.
  - Limits:
    - 5 sends per IP per hour, claimed atomically like the sign-in limit;
    - 500 sends per day in total, to protect the free D1 writes;
    - the send log keeps entries for a day.
  - Answers:
    - 201 `{inquiry}` when saved;
    - 400 `invalid` with field errors;
    - 429 `too_many` with `retryAfter`.
- **`GET /v1/inquiries`**, owner only. Returns `{inquiries}`, newest first, capped at the 500
  newest. Same shape as Dev's `Inquiry` type: `sentAt` is an ISO string and `done` a boolean.
- **`PUT /v1/inquiries/:id`**, owner only. Body `{done: boolean}`. Answers 200 `{inquiry}` or 404.
- **Shared rules.** The inquiry validation goes in `shared/inquiries.ts`, so E-Laag, Dev and the
  backend agree on kinds and limits.

**Photos.** New R2 binding `PHOTOS`, pointing at `e-laag-photos`.

- **`POST /v1/photos`**, owner only. The body is raw JPEG bytes.
  - It must be at most 2 MB and start with the JPEG signature `FF D8 FF`. Otherwise:
    413 `too_large` or 400 `not_jpeg`.
  - It is stored under a key `<timestamp>-<random>.jpg`.
  - Answers 201 `{url}`, where `url` is `<API origin>/v1/photos/<key>`.
- **`GET /v1/photos/:key`**, public. The key must match the key pattern, or the answer is 404.
  - Streams the photo from R2 with `Content-Type: image/jpeg` and
    `Cache-Control: public, max-age=31536000, immutable`. Keys never change, so caching forever
    is safe.
  - Answers 404 if the photo is missing.
- **Clean-up.**
  - After a place update succeeds, the Worker deletes our own photos that the place no longer
    uses: URLs starting with our `/v1/photos/` that were in the old `images` and aren't in the
    new list.
  - After a place delete succeeds, it deletes all of that place's own photos.
  - Other URLs, like today's sample picsum images, are left alone.
  - A failed clean-up never fails the change. It only leaves a stray photo.

### Shared (`shared/`)

- **`inquiries.ts`** holds:
  - `INQUIRY_SOURCES` and `INQUIRY_KINDS`;
  - `validateInquiry(input)`, which returns `{ok, inquiry}` or `{ok:false, errors}`;
  - the limits: name 80 characters, message 2000.

### Dev (`dev/`)

- **Live mode.** `DATA_MODE` becomes `"live"`. Local mode stays in the code for testing, but the
  app runs live.
- **Inquiries.** `listInquiries` and `setInquiryDone` call the new routes.
- **Photo upload on save.**
  - When the owner taps Save, every photo that is still on the phone (a `file://` address) is
    first shrunk to at most 1600 px on its long side, saved as JPEG at quality 0.8 (usually around
    300 KB), and uploaded. The editor then saves the place with the returned addresses.
  - The Save button shows progress, e.g. "UPLOADING 1/3…".
  - If an upload fails, the save stops with "Couldn't upload a photo. Check your connection and
    try again." Photos that already uploaded are remembered for that editing session, so a retry
    doesn't upload them twice.
  - Photos are uploaded at save time, not when picked, so a discarded edit leaves nothing behind
    in R2.
- **Old photo guard.** The live API's old refusal of `file://` photos stays as a safety net. With
  the upload step, it should never trigger.

### E-Laag (`mobile/`)

- **Sending.** `sendReport` POSTs to `<API>/v1/inquiries` with `source: "main"`, mapping the
  report `type` to `kind`.
  - A non-2xx answer or a network error throws, so the form shows its existing
    "Couldn't send your report" message.
  - On a 429 it shows: "You've sent a few reports already. Please try again in a little while."
- **Address.** The API address lives in a small `mobile/src/services/api.ts` constant. It is the
  same public address Dev uses, and it is not a secret.

### Deploy (each step approved by the owner)

1. Apply `0003_inquiries.sql` to the remote D1 database.
2. `wrangler deploy` with the `PHOTOS` binding added to `wrangler.jsonc`.
3. Smoke-test the public routes with curl:
   - send an inquiry and get 201;
   - check that the owner-only routes answer 401 without a token;
   - check that an unknown photo answers 404.

   The owner-only parts are tested through the Dev app in step 4, so the owner's password is never
   typed into a terminal.
4. Rebuild and install Dev in live mode, then walk through it on the emulator: sign in, add a place
   with a photo, see the photo come back from the backend, and handle an inquiry sent from E-Laag
   on the same emulator.

## Claude's calls (owner may correct)

- **Rate limits:** 5 inquiries per IP per hour, 500 a day in total.
- **Photo uploads:** at most 2 MB each, shrunk to 1600 px before upload.
- **When photos upload:** on Save, not when picked.
- **Clean-up:** removed photos are deleted from R2 automatically.
- **E-Laag's "too many reports" wording.**
- **Dev runs live from now on.** Local mode stays only for tests.

## Left to the builder

- Exact test layout, error-message keys, and how the upload progress is wired into the editor.
- The image-resizing library. It should be the Expo SDK 58 image manipulator, checked against the
  v58 docs.
