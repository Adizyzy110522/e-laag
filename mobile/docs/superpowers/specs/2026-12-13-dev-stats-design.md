# Dev stats: live users, installs, downloads and storage — design

Date: 2026-12-13. Status: draft for the owner's approval.

## Why

The owner wants to watch E-Laag grow and make sure it stays inside Cloudflare's free limits (zero
cost is a hard rule). Dev's Home gets a small block of numbers in the top-right corner, and a Stats
screen with the detail behind them. Only the owner sees them, behind Dev's login.

## What the owner sees

Top-right of Dev's Home, beside the "E-LAAG: DEV / Home" header:

```
E-LAAG: DEV                    ● 3 LIVE
Home                          128 INSTALLS
                          1.2 / 10 GB STORAGE
```

- **LIVE**: E-Laag installs that checked in during the last 10 minutes.
- **INSTALLS**: different E-Laag installs that have ever checked in.
- **STORAGE**: everything in the Cloudflare account's R2 buckets against the free 10 GB.
- The storage line turns Carmine at 80% (8 GB) or more.
- While loading, or if a number can't be read, it shows "—" instead. Home never shows an error
  banner for this.
- The block refreshes when Home comes into view, and every 60 seconds while Home stays on screen.

Tapping the block opens a new **Stats** screen:

```
← BACK
E-LAAG: DEV
Stats

USERS
Live now                    3
Installs                  128
Downloads                   0   (counted once the website is up)

STORAGE (R2, FREE 10 GB)
E-Laag photos          0.9 GB
Cazmire Creates        0.3 GB
Free                   8.8 GB
[■■□□□□□□□□]   1.2 / 10 GB   · as of 2:00 PM

DATABASE (D1)
e-laag               110 KB / 500 MB
```

- Bucket names get friendly labels: `e-laag-photos` → "E-Laag photos", `cazmirecreates` →
  "Cazmire Creates". Any other bucket shows its own name, so a new bucket still counts.
- "as of" is the time of Cloudflare's latest storage reading.
- If storage can't be read yet (no access key set up), that section says so in one line instead of
  showing numbers.
- Pull down to refresh.

## How each number is measured

### Live and installs: an anonymous install ID (decided)

- On first use, E-Laag makes a random ID and keeps it in its on-phone settings store
  (`expo-sqlite/kv-store`, like the Downloads choices). It is random, not tied to the person, the
  phone or a location.
- E-Laag sends it as an `X-Install-Id` header on its version check (`GET /v1/version`). Nothing
  else carries it.
- E-Laag today checks only when it opens and when it comes back to the front (at most every 5
  minutes). To count someone using it for half an hour, E-Laag also checks **every 5 minutes while
  it's in the foreground**. That reuses the existing check, so content updates arrive sooner too.
  No checks run in the background.
- The backend keeps a new D1 table `installs (id TEXT PRIMARY KEY, first_seen INTEGER, last_seen
  INTEGER)`, both times in ms. On a version check with a well-formed ID it inserts the row or moves
  `last_seen` forward, but only when the stored `last_seen` is more than 4 minutes old, so a busy
  phone costs at most one database write per check-in. A missing or malformed ID is ignored, and
  the version answer is the same either way.
- LIVE = rows with `last_seen` in the last 10 minutes. INSTALLS = all rows.
- Older APKs that don't send an ID aren't counted. The number starts at 0 when this ships.
- An app uninstalled and installed again counts as a new install. That's accepted.

### Downloads: 0 for now (decided)

The stats answer includes `downloads: 0`. When the website exists, its download button will count
downloads and this number will come from there. That's a later piece of work.

### Storage: Cloudflare's own usage reports (decided: option A)

- The backend asks Cloudflare's GraphQL Analytics API (`r2StorageAdaptiveGroups`) for the latest
  storage reading of every R2 bucket in the account: bytes (payload plus metadata) and object count.
  These are the figures Cloudflare counts against the free 10 GB. They can lag by about an hour.
- It needs a Cloudflare API token with only **Account Analytics: Read**, plus the account ID. The
  owner creates the token and stores both as Worker secrets (`CF_ANALYTICS_TOKEN`,
  `CF_ACCOUNT_ID`) with `wrangler secret put`; Claude never sees the token. The E-Laag backend gets
  no access to the gallery bucket's files.
- If either secret is missing, or Cloudflare doesn't answer, `storage` is `null` and the rest of the
  stats still work.

### Database: D1's own size report (decided: include it)

- Every D1 query result reports the database size after the query (`meta.size_after`). The stats
  route reads its counts in one batch and takes the size from there, so it needs no token.
- The ceiling shown is 500 MB: on the free plan that is the most one database can hold (5 GB is the
  total across databases). The builder confirms both limits against Cloudflare's current docs.

## Backend

- `GET /v1/stats`, owner only (same token check as the other owner routes). Answer:

  ```json
  {
    "live": 3,
    "installs": 128,
    "downloads": 0,
    "storage": {
      "limitBytes": 10000000000,
      "measuredAt": "2026-12-13T06:00:00Z",
      "buckets": [{ "name": "e-laag-photos", "bytes": 912000000, "objects": 85 }]
    },
    "database": { "bytes": 110592, "limitBytes": 500000000 }
  }
  ```

- `GET /v1/version` additionally records the install ID as described. Its answer doesn't change.
- Migration `0007_installs.sql` creates the `installs` table (with an index on `last_seen`).
- Running the migration on the live database and deploying need the owner's OK, as always.

## Dev

- `dev/src/api.ts`: `getStats()`, with the same shape in local mode (`localApi`) so the screens can
  be tried offline.
- Home: the corner block (`StatsBadge` component), opening `stats` (new screen `dev/app/stats.tsx`).
- Colours, type and labels follow the usual conventions: `useTheme()` tokens, `type.*` presets,
  uppercase tracked labels.

## Owner setup (once)

1. In the Cloudflare dashboard: My Profile → API Tokens → Create Token → Custom token. Permission:
   Account → Account Analytics → Read, for this account only. Copy the token.
2. In `backend/`: `npx wrangler secret put CF_ANALYTICS_TOKEN` (paste the token), then
   `npx wrangler secret put CF_ACCOUNT_ID` (paste the account ID from the dashboard).
3. The README gets these steps.

## Goals, non-goals, anti-goals

- Goals: the three corner numbers plus the database size; storage per project against 10 GB;
  nothing personal collected.
- Non-goals: charts or history over time, alerts or notifications, the website's download counter,
  per-town or per-place statistics.
- Anti-goals: anything that identifies a person or a phone; anything that costs money or eats a
  noticeable share of the free daily limits; giving E-Laag's backend access to the gallery files.

## Approaches considered (storage)

- **A. Cloudflare's usage reports (chosen).** Exact billed figures per bucket and read-only access,
  at the cost of a one-time token setup and about an hour's lag.
- **B. Count the files with an R2 binding to each bucket.** No token and always current, but E-Laag's
  backend would get full access to the gallery bucket just to measure it.

## Left to the builder

- The random ID's exact form (a UUID-shaped 128-bit random string is enough; it isn't a secret).
- The exact GraphQL query shape and time window, checked against Cloudflare's GraphQL docs.
- Whether GB means 10^9 or 2^30 bytes in Cloudflare's free-tier figures; default 10^9 unless the docs
  say otherwise.
- Tests for each part: the backend (owner-only stats, the live window, the write throttle, bad IDs
  ignored, storage from a faked Cloudflare answer, storage `null` without secrets); E-Laag (ID made
  once and reused, sent on the version check, the 5-minute foreground check, none in the background);
  Dev (corner values and dashes, Carmine at 80%, opening Stats, the per-project split).
