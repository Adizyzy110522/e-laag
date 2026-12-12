# Dev v1, Step 1: Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Cloudflare Worker with a D1 database that:
- serves E-Laag's places publicly;
- lets only the signed-in owner add, edit and delete them;
- starts with today's 24 sample places.

**Architecture:**
- **`shared/`** (new, RN-free TypeScript) holds the `Place` type, the area, type and amenity
  lists, and `validatePlace`.
- **`backend/`** (new) is a Worker with plain `fetch` routing:
  - D1 `places` and `meta(version)` tables;
  - PBKDF2 password check against a Worker secret;
  - HMAC-signed 30-day tokens;
  - per-IP sign-in rate limiting in D1.
- **Every write** is one D1 batch that changes the place and bumps `version`.
- **The seed SQL** is generated from `mobile/src/data/mock.ts`, so ids and data match E-Laag
  exactly.

**Tech Stack:**
- wrangler 4.x;
- Vitest 4 with `@cloudflare/vitest-plugin` v1 (formerly `vitest-pool-workers`; import from the
  package root, not `/config`);
- TypeScript;
- `tsx` for scripts;
- Node 24.

**Spec:** `mobile/docs/superpowers/specs/2026-12-11-dev-app-places-design.md` (Backend section,
plus Calls and Branch).

## Global Constraints

- **Free plan only.** No paid features, no custom domain. Workers free tier is 100k req/day; D1 is
  5M rows read and 100k rows written per day.
- **No secrets in the repo.**
  - `OWNER_PASSWORD_HASH` and `TOKEN_SECRET` are Worker secrets.
  - Test-only values may sit in `vitest.config.ts`.
  - The D1 `database_id` is not a secret.
- **`mobile/` is untouched in this step.** That includes its `package.json`, `node_modules` and
  Android build. `backend/` only *reads* `mobile/src/data/mock.ts`, in the seed script.
- **Place ids stay as in `mock.ts`** (`matalom-1` …). New ids are the area id, a slug of the name,
  and a 4-char base36 suffix.
- **Required place fields:**
  - `name`;
  - `category` (one of the 7 `PlaceType`s);
  - `areaId` (`matalom` | `bato` | `hilongos`);
  - `location.lat`/`lng` inside `[124.0, 9.9, 126.1, 12.65]` (lng/lat bounds);
  - `location.address`.

  Every other field may be empty, but must have the right type.
- **Git:** no commits. This work rides uncommitted on `feature/home-events-card` (owner's
  decision). Every file in this step is under `shared/` or `backend/`.
- **Comments:** plain, friendly English that explains the intent.
- **Checks:** `npm test` and `npx tsc --noEmit` in each of `shared/` and `backend/` are green at
  the end of each task.

## Review Focus

1. **Brute-forcing the password.**
   - The 6th wrong attempt from one IP within 15 minutes gets `429`.
   - Another IP is still allowed.
   - A success clears that IP's count.
   - Pinned in Task 4.
2. **A token that's tampered with, expired, or signed with another secret** must give `401`.
   That includes `Bearer` with garbage and a missing header. Pinned in Task 4.
3. **A write that fails part-way** must not bump `version` or leave half a change. Both happen in
   one `db.batch`. Pinned in Task 5 (`invalid write leaves version unchanged`).
4. **Updating a place keeps its list position.** `PUT` uses `UPDATE`, not `INSERT OR REPLACE`
   (which would change rowid order). Pinned in Task 5.
5. **Weird input.**
   - `/v1/places/:id` with an unknown id gives `404`.
   - A body that isn't JSON gives `400`.
   - The body's `id` and `areaId` can't change a place's id.
   - Unknown amenity keys give `400`.
   - Pinned in Tasks 1 and 5.

---

### Task 1: `shared/`: place types, lists and `validatePlace`

**Files:**
- Create: `shared/package.json` (name `@elaag/shared`, private, `"type": "module"`; devDeps
  `typescript`, `vitest@^4`; scripts `test: vitest run`)
- Create: `shared/tsconfig.json` (strict, `noEmit`, ES2022)
- Create: `shared/places.ts`
- Test: `shared/__tests__/places.test.ts`

**Interfaces:**
- Produces, in `shared/places.ts`:
  - `PLACE_TYPES` (the 7 strings from `mock.ts`, same order) and
    `type PlaceType = (typeof PLACE_TYPES)[number]`.
  - `AREAS = [{ id: "matalom", name: "Matalom" }, { id: "bato", name: "Bato" }, { id: "hilongos", name: "Hilongos" }] as const`.
  - `AMENITY_KEYS` (the 10 keys from `mobile/src/data/catalog.ts`, same order) and
    `type AmenityKey`.
  - `REGION_BOUNDS = [124.0, 9.9, 126.1, 12.65] as const`, as `[minLng, minLat, maxLng, maxLat]`.
  - `type Place`, field-for-field identical to `mobile/src/data/mock.ts` `Place`. Task 3's
    type-check proves it.
  - `type PlaceInput = Omit<Place, "id">`.
  - `validatePlace(input: unknown): { ok: true; place: PlaceInput } | { ok: false; errors: Record<string, string> }`
    - Error keys are field paths: `"name"`, `"location.address"`, `"location.lat"`,
      `"amenities"` …
    - It trims strings.
    - Missing optional lists become `[]`.
    - A missing `openDays` becomes `[]`.
    - A missing `contact.phones` becomes `[]`.

- [ ] **Step 1: Write the failing tests**
  - `valid sample passes and is normalised`: a full place, plus one with only the required
    fields → `ok: true`. Optional lists come back as `[]`, and the name is trimmed.
  - `required fields`:
    - each missing or blank → that key is in `errors`:
      - name;
      - category;
      - areaId;
      - location.lat/lng (missing, or `NaN`);
      - location.address (blank or only spaces).
  - `pin must be inside Region 8`: `{lat: 14.6, lng: 121.0}` (Manila) → `errors["location.lat"]`
    or `["location"]` is set. `{lat: 10.35, lng: 124.78}` passes.
  - `unknown area / type / amenity rejected`: `areaId: "cebu"`, `category: "Mall"`,
    `amenities: ["wifi", "jacuzzi"]` → each errors.
  - `wrong shapes rejected`:
    - `openDays: [7]`;
    - `hours: [{label: "x"}]` (missing time);
    - `fees: "free"`;
    - `contact.phones: "0917"` → errors.
  - `non-object input`: `validatePlace(null)` and `validatePlace("x")` → `ok: false`.
- [ ] **Step 2: Run** `cd shared && npm install && npm test`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `shared/places.ts`** as in the Interfaces block. Hand-written checks; no
  zod.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: PASS.

---

### Task 2: `backend/` scaffold, schema and `GET /v1/version`

**Files:**
- Create: `backend/package.json`
  - devDeps: `wrangler@^4`, `vitest@^4`, `@cloudflare/vitest-plugin@^1`, `typescript`, `tsx`,
    `@cloudflare/workers-types`.
  - scripts:
    - `test: vitest run`
    - `dev: wrangler dev`
    - `seed: tsx scripts/make-seed.ts`
    - `hash-password: tsx scripts/hash-password.ts`
    - `deploy: wrangler deploy`
- Create: `backend/wrangler.jsonc`
  - name `e-laag-api`;
  - `main: src/index.ts`;
  - today's `compatibility_date`;
  - `d1_databases: [{ binding: "DB", database_name: "e-laag", database_id: "REPLACE_AT_DEPLOY", migrations_dir: "migrations" }]`.
- Create: `backend/tsconfig.json`, `backend/.gitignore` (`node_modules`, `.wrangler`, `.dev.vars`)
- Create: `backend/migrations/0001_init.sql`
  - `places(id TEXT PRIMARY KEY, area_id TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`;
  - `meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)` with `('version','1')`;
  - `login_attempts(ip TEXT NOT NULL, at INTEGER NOT NULL)` and an index on `(ip, at)`.
- Create: `backend/vitest.config.ts` (the `cloudflareTest()` plugin)
  - `readD1Migrations("migrations")` goes into binding `TEST_MIGRATIONS`;
  - test bindings `TOKEN_SECRET: "test-secret"` and
    `OWNER_PASSWORD_HASH: await hashPassword("correct horse")`, imported from `src/auth.ts`.
    Task 4 adds that import. Until then, use a placeholder string.
- Create: `backend/test/apply-migrations.ts`
  - `applyD1Migrations(env.DB, env.TEST_MIGRATIONS)` from `cloudflare:test`.
- Create: `backend/src/index.ts` (a router: `method + path` → handler)
  - JSON helpers `json(body, status)`;
  - unknown path → `404 {error:"not_found"}`;
  - wrong method → `405`.
- Test: `backend/test/version.test.ts`

**Interfaces:**
- Produces:
  - `export interface Env { DB: D1Database; TOKEN_SECRET: string; OWNER_PASSWORD_HASH: string }`
  - `GET /v1/version` → `200 { version: number }`, read from `meta`.
  - All JSON responses send `Cache-Control: no-store`.

- [ ] **Step 1: Write the failing tests**, using `exports.default.fetch` / `SELF` from
  `cloudflare:test`:
  - `version starts at 1`: `GET /v1/version` → `200`, `{ version: 1 }`, plus the `no-store`
    header.
  - `unknown route is 404`.
  - `wrong method is 405`: `POST /v1/version` → `405`.
- [ ] **Step 2: Run** `cd backend && npm install && npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: PASS.

---

### Task 3: Seed from E-Laag's sample places + `GET /v1/places`

**Files:**
- Create: `backend/scripts/make-seed.ts`
  - It imports `places` from `../../mobile/src/data/mock` **typed as `Place[]` from `shared`**.
    A type mismatch fails `tsc`, which proves the two types match.
  - It writes `backend/migrations/0002_seed.sql`:
    - one `INSERT INTO places (id, area_id, data, updated_at)` per place, in `mock.ts` order;
    - `data` is the JSON of the place without `id` and `areaId`;
    - SQL strings are escaped by doubling `'`.
- Create (generated, checked in with the change): `backend/migrations/0002_seed.sql`
- Modify: `backend/src/index.ts`, adding `GET /v1/places`.
- Test: `backend/test/places-read.test.ts`

**Interfaces:**
- Consumes: `Place` from `shared/places.ts`.
- Produces: `GET /v1/places` → `200 { version: number, places: Place[] }`.
  - The order is `ORDER BY rowid`.
  - Each place is rebuilt as `{ id, areaId, ...JSON.parse(data) }`.

- [ ] **Step 1: Write the failing tests**
  - `seeded with the 24 sample places in order`:
    - 24 places;
    - `places[0].id === "matalom-1"`;
    - `places[23].id === "hilongos-8"`;
    - version 1.
  - `a seeded place round-trips intact`: `matalom-5` equals the matching `mock.ts` place exactly,
    including its 7 picsum `images`. The test imports `places` from the mock directly.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL (no route, no seed).
- [ ] **Step 3: Write the script, run `npm run seed`, add the route.**
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: PASS.

---

### Task 4: Sign in, tokens and rate limiting

**Files:**
- Create: `backend/src/auth.ts`
- Create: `backend/scripts/hash-password.ts`
  - It reads the password from stdin without echo, using `readline` with muted output.
  - It prints the hash, with the `wrangler secret put OWNER_PASSWORD_HASH` command to paste it
    into.
  - It never writes the hash to a file.
- Modify: `backend/src/index.ts`, adding `POST /v1/session`.
- Modify: `backend/vitest.config.ts`, using the real `hashPassword`.
- Test: `backend/test/auth.test.ts`

**Interfaces:**
- Produces, in `src/auth.ts` (WebCrypto only, so it runs in both Workers and Node 24):
  - `hashPassword(password: string, salt?: Uint8Array): Promise<string>`
    - Format: `pbkdf2$100000$<saltB64>$<hashB64>`.
    - It uses SHA-256 and a 16-byte random salt.
    - 100000 iterations is the Workers maximum.
  - `verifyPassword(password: string, stored: string): Promise<boolean>`
    - A constant-time compare.
    - It returns false on a malformed `stored`.
  - `makeToken(secret: string, now: number): Promise<{ token: string; expiresAt: number }>`
    - The token is `<expiresAt>.<base64url(HMAC-SHA256(secret, "owner:" + expiresAt))>`.
    - `expiresAt = now + 30 days`.
  - `checkToken(secret: string, header: string | null, now: number): Promise<boolean>`
    - It needs `Bearer `.
    - It checks the signature with `crypto.subtle.verify`.
    - It needs `expiresAt > now`.
- **`POST /v1/session`** `{ password }`:
  - The IP comes from `CF-Connecting-IP` (`"local"` if absent).
  - If that IP has ≥ 5 `login_attempts` in the last 15 min → `429 { error: "too_many_attempts", retryAfter: seconds }`.
  - Wrong password → insert an attempt, then `401 { error: "wrong_password" }`.
  - Right password → delete that IP's attempts, then `200 { token, expiresAt }`.
  - Old attempts (> 1 day) are deleted on each call.

- [ ] **Step 1: Write the failing tests**
  - `hash/verify`:
    - the right password → true;
    - a wrong one → false;
    - a malformed stored value → false;
    - two hashes of the same password differ (salt).
  - `token`:
    - valid → true;
    - expired (`now` after `expiresAt`) → false;
    - a changed signature character → false;
    - signed with another secret → false;
    - `null`, `"Bearer"`, `"Basic x"` → false.
  - `session: right password gives a 30-day token`.
  - `session: wrong password is 401`.
  - `session: 6th wrong try in 15 min is 429`:
    - all from IP A → the 6th is `429`;
    - IP B is still `401`;
    - after `vi.setSystemTime(+16 min)`, IP A gets `401` again, not `429`.
  - `session: success clears that IP's failures`: 4 wrong, then right, then 5 wrong → the last is
    `401`, not `429`.
  - `session: bad body is 400`: not JSON, or no `password`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: PASS.

---

### Task 5: Add, edit and delete places

**Files:**
- Modify: `backend/src/index.ts`, adding:
  - `POST /v1/places`;
  - `PUT /v1/places/:id`;
  - `DELETE /v1/places/:id`.
- Create: `backend/src/ids.ts` (`newPlaceId`)
- Test: `backend/test/places-write.test.ts`, `backend/test/ids.test.ts`

**Interfaces:**
- Consumes: `validatePlace` (`shared`) and `checkToken` (Task 4).
- Produces:
  - `newPlaceId(areaId: string, name: string, rand: () => number = Math.random): string`
    - `"<areaId>-<slug>-<4 base36>"`;
    - the slug is lowercase ASCII with `-` between words, max 40 chars;
    - an empty slug becomes `"place"`.
  - **Auth on every write:** without a valid `Authorization` token → `401 { error: "unauthorized" }`.
  - **`POST`:**
    - validate (`400 { error: "invalid", errors }`);
    - `id = newPlaceId(...)`;
    - batch: `INSERT` plus a version bump;
    - → `201 { version, place }`.
  - **`PUT /:id`:**
    - `404` if the id is missing;
    - validate the body;
    - the body's `id` is ignored, and the `areaId` comes from the validated body;
    - batch: `UPDATE places SET area_id=?, data=?, updated_at=? WHERE id=?` plus a version bump;
    - → `200 { version, place }`.
  - **`DELETE /:id`:** `404` if missing; batch: `DELETE` plus a version bump; → `200 { version }`.
  - **The version bump:** `UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'version'`.
    The new version is read back in the same batch.

- [ ] **Step 1: Write the failing tests** (a `signIn()` helper posts the test password and returns
  the token)
  - `newPlaceId`: `("bato", "Kuya's Grill & Bar!", () => 0)` → matches
    `/^bato-kuyas-grill-bar-[0-9a-z]{4}$/`; `("bato", "  ", …)` → `bato-place-…`.
  - `writes need a valid token`: POST, PUT and DELETE without a token, or with a bad one → `401`;
    version is unchanged.
  - `create`:
    - valid minimal place → `201`;
    - the id starts with `bato-`;
    - the new place is last in `GET /v1/places`;
    - version 2.
  - `create invalid is 400 and changes nothing`:
    - a missing address → `400`;
    - `errors["location.address"]` is set;
    - the count is still 24 and the version 1.
  - `update keeps position and id`:
    - PUT `matalom-3` with a new name, and a body `id: "hacked"` → `200`;
    - `GET` shows index 2 still `matalom-3` with the new name;
    - version 2.
  - `update unknown id is 404`.
  - `delete`: `DELETE /v1/places/bato-4` → `200`; 23 places; version 2. Deleting again → `404`.
  - `each write bumps the version once`: create, update, delete → version 4.
  - `bad JSON body is 400`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit` in `backend/` and `shared/`. Expected: PASS.

---

### Task 6: Deploy with the owner (STOP: outward-facing, owner present)

No code. Claude prepares and explains each command. **The owner runs or approves each one.** The
owner types the password; Claude never sees it.

- [ ] **Step 1:** The owner runs `cd backend && npx wrangler login` (it opens the browser).
- [ ] **Step 2:** `npx wrangler d1 create e-laag`. Copy the printed `database_id` into
  `wrangler.jsonc`; it's not a secret.
- [ ] **Step 3:** `npx wrangler d1 migrations apply e-laag --remote`. Expected: 0001 and 0002
  applied.
- [ ] **Step 4:** In **PowerShell** (not Git Bash, which would show the typing), the owner runs
  `npm run hash-password` and types the Dev password twice. Then they run
  `npx wrangler secret put OWNER_PASSWORD_HASH` and paste the printed hash when asked.
- [ ] **Step 5:** Generate a random secret locally and put it with
  `npx wrangler secret put TOKEN_SECRET`, without echoing it.
- [ ] **Step 6:** `npm run deploy`, then note the `https://e-laag-api.<subdomain>.workers.dev`
  URL.
- [ ] **Step 7: Smoke test.**
  - `curl <url>/v1/version` → `{"version":1}`.
  - `curl <url>/v1/places` → 24 places.
  - `POST /v1/places` with no token → `401`.
  - The owner signs in for real (`POST /v1/session`) while `npx wrangler tail` runs. Expected:
    `200` and no `exceededCpu`. (Hashes use 40k PBKDF2 rounds, about 6 ms, to fit the Free
    plan's 10 ms CPU limit; final review finding.)
- [x] **Step 8:** Record the URL in the plan for step 2. It is public, not a secret.
  - **Live URL:** https://e-laag-api.zyrell-baculi3.workers.dev (deployed 2026-12-11).
