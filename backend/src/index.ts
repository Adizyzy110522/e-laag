// E-Laag's API. Anyone can read places; only the signed-in owner can change them.
// Routing is a plain table of "METHOD path" → handler, to keep the Worker tiny.
import { validateEvent, type EventInput } from "../../shared/events";
import { newEventId } from "../../shared/ids";
import { validateInquiry } from "../../shared/inquiries";
import { validatePlace, type PlaceInput } from "../../shared/places";
import { DATABASE_LIMIT_BYTES, isInstallId, type Stats } from "../../shared/stats";
import { legacyBadges, validateTowns, type Town } from "../../shared/towns";
import { checkToken, makeToken, verifyPassword } from "./auth";
import { newPlaceId } from "./ids";
import { countInstalls, recordInstall } from "./installs";
import { readStorage } from "./storage";
import type { PresenceLine } from "./presence";

// The live line is a Durable Object; Cloudflare finds its class through this export.
export { PresenceLine } from "./presence";

export interface Env {
  DB: D1Database;
  PHOTOS: R2Bucket;
  // The live line for Dev's online switch (see presence.ts).
  PRESENCE: DurableObjectNamespace<PresenceLine>;
  TOKEN_SECRET: string;
  OWNER_PASSWORD_HASH: string;
  // Optional: a read-only Cloudflare analytics token and the account it reads, for storage stats.
  CF_ANALYTICS_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
}

// Every answer is JSON, and never cached: apps must always see the latest places.
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

type Handler = (req: Request, env: Env, params: Record<string, string>) => Promise<Response>;
type Route = { method: string; pattern: RegExp; keys: string[]; handler: Handler };

const routes: Route[] = [];

// "/v1/places/:id" becomes a regex that captures `id`.
function route(method: string, path: string, handler: Handler) {
  const keys: string[] = [];
  const source = path.replace(/:(\w+)/g, (_, key: string) => {
    keys.push(key);
    return "([^/]+)";
  });
  routes.push({ method, pattern: new RegExp(`^${source}$`), keys, handler });
}

// The current data version. Apps poll this and only download places when it changes.
async function readVersion(db: D1Database): Promise<number> {
  const row = await db.prepare("SELECT value FROM meta WHERE key = 'version'").first<{ value: string }>();
  return Number(row?.value ?? 0);
}

// Whether the owner has Dev's switch on Online. No row yet means offline.
async function readDevOnline(db: D1Database): Promise<boolean> {
  const row = await db.prepare("SELECT value FROM meta WHERE key = 'dev_online'").first<{ value: string }>();
  return row?.value === "1";
}

// E-Laag sends its anonymous install ID with this check, which is how Dev's stats count live
// users and installs. Counting must never get in the way of the answer, so any failure (a junk
// ID, the installs table not there yet) is ignored.
route("GET", "/v1/version", async (req, env) => {
  const id = req.headers.get("X-Install-Id");
  if (isInstallId(id)) {
    try {
      await recordInstall(env.DB, id, Date.now());
    } catch {
      // Not counted this time; the version still goes out.
    }
  }
  // Dev's online switch rides along, so E-Laag learns it without asking separately.
  const [version, devOnline] = await Promise.all([readVersion(env.DB), readDevOnline(env.DB)]);
  return json({ version, devOnline });
});

// Every place, in the order they were added (rowid), with the version they belong to.
// Version and places are read in one batch so they always match each other.
route("GET", "/v1/places", async (_req, env) => {
  const [meta, rows] = await env.DB.batch([
    env.DB.prepare("SELECT value FROM meta WHERE key = 'version'"),
    env.DB.prepare("SELECT id, area_id, data FROM places ORDER BY rowid"),
  ]);
  const version = Number((meta.results[0] as { value: string } | undefined)?.value ?? 0);
  const places = (rows.results as { id: string; area_id: string; data: string }[]).map((r) => ({
    id: r.id,
    areaId: r.area_id,
    ...JSON.parse(r.data),
  }));
  return json({ version, places });
});

// Turns event rows back into events (town column + JSON blob).
const toEvents = (rows: unknown[]) =>
  (rows as { id: string; area_id: string; data: string }[]).map((r) => ({
    id: r.id,
    areaId: r.area_id,
    ...JSON.parse(r.data),
  }));

// Every event, in the order they were added, with the version they belong to (for Dev).
route("GET", "/v1/events", async (_req, env) => {
  const [meta, rows] = await env.DB.batch([
    env.DB.prepare("SELECT value FROM meta WHERE key = 'version'"),
    env.DB.prepare("SELECT id, area_id, data FROM events ORDER BY rowid"),
  ]);
  const version = Number((meta.results[0] as { value: string } | undefined)?.value ?? 0);
  return json({ version, events: toEvents(rows.results) });
});

// The towns in the owner's order, hidden ones included.
const selectTowns = (db: D1Database) => db.prepare("SELECT id, name, logo, cover, shown FROM towns ORDER BY sort");
type TownRow = { id: string; name: string; logo: string | null; cover: string | null; shown: number };
const toTowns = (rows: unknown[]): Town[] =>
  (rows as TownRow[]).map((r) => {
    const town: Town = { id: r.id, name: r.name, shown: r.shown === 1 };
    if (r.logo) town.logo = r.logo;
    if (r.cover) town.cover = r.cover;
    return town;
  });
// The ids places and events may use: every listed town, hidden ones too, so the owner can
// fill a town before showing it.
async function townIds(db: D1Database): Promise<string[]> {
  const rows = await db.prepare("SELECT id FROM towns").all<{ id: string }>();
  return rows.results.map((r) => r.id);
}

// Everything E-Laag shows, read in one batch so places and events always belong to the
// same version: a half-old, half-new download can't happen.
route("GET", "/v1/content", async (_req, env) => {
  const [meta, placeRows, eventRows, townRows] = await env.DB.batch([
    env.DB.prepare("SELECT value FROM meta WHERE key = 'version'"),
    env.DB.prepare("SELECT id, area_id, data FROM places ORDER BY rowid"),
    env.DB.prepare("SELECT id, area_id, data FROM events ORDER BY rowid"),
    selectTowns(env.DB),
  ]);
  const version = Number((meta.results[0] as { value: string } | undefined)?.value ?? 0);
  const places = (placeRows.results as { id: string; area_id: string; data: string }[]).map((r) => ({
    id: r.id,
    areaId: r.area_id,
    ...JSON.parse(r.data),
  }));
  const towns = toTowns(townRows.results);
  // `badges` is the old shape, kept for E-Laag apps installed before towns existed.
  return json({ version, places, events: toEvents(eventRows.results), towns, badges: legacyBadges(towns) });
});

// Reads a JSON body, or returns null if it isn't JSON.
async function readJson(req: Request): Promise<unknown | null> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

// Sign-in limits: 5 wrong passwords per IP per 15 minutes; the log is kept for a day at most.
const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const KEEP_ATTEMPTS_MS = 24 * 60 * 60 * 1000;

// The owner signs in with their password and gets a 30-day token for the Dev app.
route("POST", "/v1/session", async (req, env) => {
  const body = await readJson(req);
  const password = (body as { password?: unknown } | null)?.password;
  if (typeof password !== "string" || password === "") return json({ error: "bad_request" }, 400);

  const ip = req.headers.get("CF-Connecting-IP") ?? "local";
  const now = Date.now();

  // Tidy up old attempts, then claim one of this IP's 5 tries *before* checking the
  // password. The claim is a single statement ("add a row only if there are fewer than 5"),
  // so many requests fired at the same moment can't all slip in under the limit.
  const since = now - FAIL_WINDOW_MS;
  const [, claim] = await env.DB.batch([
    env.DB.prepare("DELETE FROM login_attempts WHERE at < ?").bind(now - KEEP_ATTEMPTS_MS),
    env.DB.prepare(
      `INSERT INTO login_attempts (ip, at)
       SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM login_attempts WHERE ip = ?1 AND at > ?3) < ?4`,
    ).bind(ip, now, since, MAX_FAILS),
  ]);

  if (claim.meta.changes !== 1) {
    // No tries left. They may try again once enough failures have aged out of the window.
    const recent = await env.DB.prepare("SELECT at FROM login_attempts WHERE ip = ? AND at > ? ORDER BY at")
      .bind(ip, since)
      .all<{ at: number }>();
    const fails = recent.results;
    const oldest = fails[Math.max(0, fails.length - MAX_FAILS)]?.at ?? now;
    const retryAfter = Math.max(1, Math.ceil((oldest + FAIL_WINDOW_MS - now) / 1000));
    const res = json({ error: "too_many_attempts", retryAfter }, 429);
    res.headers.set("Retry-After", String(retryAfter));
    return res;
  }

  // A wrong password keeps the claimed row as a failure; the right one clears them all.
  if (!(await verifyPassword(password, env.OWNER_PASSWORD_HASH))) return json({ error: "wrong_password" }, 401);

  await env.DB.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run();
  return json(await makeToken(env.TOKEN_SECRET, now));
});

// --- Owner-only changes ---
// Each change runs as one D1 batch (a single transaction): change the place, bump the
// version, read the new version back. If any part fails, none of it happens.

// Returns a 401 response unless the request carries a valid owner token.
async function denyUnlessOwner(req: Request, env: Env): Promise<Response | null> {
  const ok = await checkToken(env.TOKEN_SECRET, req.headers.get("Authorization"), Date.now());
  return ok ? null : json({ error: "unauthorized" }, 401);
}

// Validates the request body as a place, or returns the 400 response to send instead.
// `sentImages` says whether the body had an `images` field at all.
async function readPlace(req: Request, db: D1Database): Promise<{ place: PlaceInput; sentImages: boolean } | { error: Response }> {
  const body = await readJson(req);
  if (body === null) return { error: json({ error: "bad_request" }, 400) };
  const check = validatePlace(body, await townIds(db));
  if (!check.ok) return { error: json({ error: "invalid", errors: check.errors }, 400) };
  return { place: check.place, sentImages: "images" in (body as object) };
}

// Splits a place into its own columns and the JSON blob, the same way the seed does.
const placeData = (place: PlaceInput) => {
  const { areaId: _areaId, ...rest } = place;
  return JSON.stringify(rest);
};

// Bumps the version, but only if the statement just before it changed exactly one row.
// That way a PUT or DELETE that matched nothing leaves the version alone.
const bumpIfChanged = (db: D1Database) =>
  db.prepare("UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'version' AND changes() = 1");
const selectVersion = (db: D1Database) => db.prepare("SELECT value FROM meta WHERE key = 'version'");
const versionOf = (r: D1Result) => Number((r.results[0] as { value: string }).value);

route("POST", "/v1/places", async (req, env) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const read = await readPlace(req, env.DB);
  if ("error" in read) return read.error;

  const { place } = read;
  const id = newPlaceId(place.areaId, place.name);
  const [, , v] = await env.DB.batch([
    env.DB.prepare("INSERT INTO places (id, area_id, data, updated_at) VALUES (?, ?, ?, ?)").bind(
      id,
      place.areaId,
      placeData(place),
      Date.now(),
    ),
    bumpIfChanged(env.DB),
    selectVersion(env.DB),
  ]);
  await announceVersion(env, versionOf(v));
  return json({ version: versionOf(v), place: { id, ...place } }, 201);
});

// Edits keep the place's id and its spot in the list (UPDATE, never delete-and-insert).
// Any `id` in the body is ignored: the id in the URL is the one that counts.
route("PUT", "/v1/places/:id", async (req, env, { id }) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const read = await readPlace(req, env.DB);
  if ("error" in read) return read.error;

  const { place } = read;
  const before = await imagesOf(env.DB, id);
  if (before === null) return json({ error: "not_found" }, 404);
  // An edit that leaves `images` out keeps the place's current photos instead of wiping them.
  // Sending `images` (even []) replaces them on purpose.
  if (!read.sentImages) place.images = before;
  const [updated, , v] = await env.DB.batch([
    env.DB.prepare("UPDATE places SET area_id = ?, data = ?, updated_at = ? WHERE id = ?").bind(
      place.areaId,
      placeData(place),
      Date.now(),
      id,
    ),
    bumpIfChanged(env.DB),
    selectVersion(env.DB),
  ]);
  if (updated.meta.changes !== 1) return json({ error: "not_found" }, 404);
  const origin = new URL(req.url).origin;
  const kept = new Set(ownPhotoKeys(place.images, origin));
  await forgetPhotos(env, ownPhotoKeys(before, origin).filter((k) => !kept.has(k)));
  await announceVersion(env, versionOf(v));
  return json({ version: versionOf(v), place: { id, ...place } });
});

route("DELETE", "/v1/places/:id", async (req, env, { id }) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;

  const before = (await imagesOf(env.DB, id)) ?? [];
  const [deleted, , v] = await env.DB.batch([
    env.DB.prepare("DELETE FROM places WHERE id = ?").bind(id),
    bumpIfChanged(env.DB),
    selectVersion(env.DB),
  ]);
  if (deleted.meta.changes !== 1) return json({ error: "not_found" }, 404);
  await forgetPhotos(env, ownPhotoKeys(before, new URL(req.url).origin));
  await announceVersion(env, versionOf(v));
  return json({ version: versionOf(v) });
});

// --- Events (owner-only changes, same pattern as places) ---

async function readEvent(req: Request, db: D1Database): Promise<{ event: EventInput } | { error: Response }> {
  const body = await readJson(req);
  if (body === null) return { error: json({ error: "bad_request" }, 400) };
  const check = validateEvent(body, await townIds(db));
  if (!check.ok) return { error: json({ error: "invalid", errors: check.errors }, 400) };
  return { event: check.event };
}

const eventData = (event: EventInput) => {
  const { areaId: _areaId, ...rest } = event;
  return JSON.stringify(rest);
};

// Every photo an event uses: its slideshow and its activities' pictures.
const photosOfEvent = (e: { images?: unknown; activities?: unknown }): string[] => [
  ...(Array.isArray(e.images) ? e.images : []),
  ...(Array.isArray(e.activities) ? e.activities.map((a) => (a as { image?: unknown })?.image) : []),
].filter((u): u is string => typeof u === "string");

// An event's current photos, or null if there's no such event.
async function eventPhotosOf(db: D1Database, id: string): Promise<string[] | null> {
  const row = await db.prepare("SELECT data FROM events WHERE id = ?").bind(id).first<{ data: string }>();
  return row ? photosOfEvent(JSON.parse(row.data)) : null;
}

route("POST", "/v1/events", async (req, env) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const read = await readEvent(req, env.DB);
  if ("error" in read) return read.error;
  const { event } = read;
  const id = newEventId(event.areaId, event.title);
  const [, , v] = await env.DB.batch([
    env.DB.prepare("INSERT INTO events (id, area_id, data, updated_at) VALUES (?, ?, ?, ?)").bind(
      id,
      event.areaId,
      eventData(event),
      Date.now(),
    ),
    bumpIfChanged(env.DB),
    selectVersion(env.DB),
  ]);
  await announceVersion(env, versionOf(v));
  return json({ version: versionOf(v), event: { id, ...event } }, 201);
});

route("PUT", "/v1/events/:id", async (req, env, { id }) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const read = await readEvent(req, env.DB);
  if ("error" in read) return read.error;
  const { event } = read;
  const before = await eventPhotosOf(env.DB, id);
  if (before === null) return json({ error: "not_found" }, 404);
  const [updated, , v] = await env.DB.batch([
    env.DB.prepare("UPDATE events SET area_id = ?, data = ?, updated_at = ? WHERE id = ?").bind(
      event.areaId,
      eventData(event),
      Date.now(),
      id,
    ),
    bumpIfChanged(env.DB),
    selectVersion(env.DB),
  ]);
  if (updated.meta.changes !== 1) return json({ error: "not_found" }, 404);
  const origin = new URL(req.url).origin;
  const kept = new Set(ownPhotoKeys(photosOfEvent(event), origin));
  await forgetPhotos(env, ownPhotoKeys(before, origin).filter((k) => !kept.has(k)));
  await announceVersion(env, versionOf(v));
  return json({ version: versionOf(v), event: { id, ...event } });
});

route("DELETE", "/v1/events/:id", async (req, env, { id }) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const before = (await eventPhotosOf(env.DB, id)) ?? [];
  const [deleted, , v] = await env.DB.batch([
    env.DB.prepare("DELETE FROM events WHERE id = ?").bind(id),
    bumpIfChanged(env.DB),
    selectVersion(env.DB),
  ]);
  if (deleted.meta.changes !== 1) return json({ error: "not_found" }, 404);
  await forgetPhotos(env, ownPhotoKeys(before, new URL(req.url).origin));
  await announceVersion(env, versionOf(v));
  return json({ version: versionOf(v) });
});

// --- Photos ---
// The owner uploads JPEGs from Dev; anyone can view them. The bucket itself stays private.

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const PHOTO_KEY = /^\d{13}-[a-z0-9]{8}\.(jpg|png)$/;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const typeOfKey = (key: string) => (key.endsWith(".png") ? "image/png" : "image/jpeg");

// A place's current photo list, or null if there's no such place.
async function imagesOf(db: D1Database, id: string): Promise<string[] | null> {
  const row = await db.prepare("SELECT data FROM places WHERE id = ?").bind(id).first<{ data: string }>();
  if (!row) return null;
  const images = (JSON.parse(row.data) as { images?: unknown }).images;
  return Array.isArray(images) ? images.filter((u): u is string => typeof u === "string") : [];
}

// The keys of the photos in `urls` that live in our bucket. Anything else (sample picsum
// pictures, links elsewhere) is never ours to delete.
export function ownPhotoKeys(urls: string[], origin: string): string[] {
  const prefix = `${origin}/v1/photos/`;
  return urls.filter((u) => u.startsWith(prefix)).map((u) => u.slice(prefix.length)).filter((k) => PHOTO_KEY.test(k));
}

// Deletes photos nobody uses any more. A failure only leaves a stray file behind, so it never
// fails the change the owner just made.
async function forgetPhotos(env: Env, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  try {
    await env.PHOTOS.delete(keys);
  } catch (e) {
    console.error("Couldn't delete old photos", keys, e);
  }
}

route("POST", "/v1/photos", async (req, env) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  // Trust the bytes, not the headers: measure the body and check the file's signature.
  // Photos are JPEG; logos are PNG so a see-through background stays see-through.
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength > MAX_PHOTO_BYTES) return json({ error: "too_large" }, 413);
  const isJpeg = bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes.byteLength >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b);
  if (!isJpeg && !isPng) return json({ error: "not_image" }, 400);
  const key = `${Date.now()}-${randomTag(8)}.${isPng ? "png" : "jpg"}`;
  await env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: typeOfKey(key) } });
  return json({ url: `${new URL(req.url).origin}/v1/photos/${key}` }, 201);
});

// A photo's key never changes and is never reused, so phones and Cloudflare may cache it forever.
route("GET", "/v1/photos/:key", async (_req, env, { key }) => {
  if (!PHOTO_KEY.test(key)) return json({ error: "not_found" }, 404);
  const photo = await env.PHOTOS.get(key);
  if (!photo) return json({ error: "not_found" }, 404);
  return new Response(photo.body, {
    headers: { "Content-Type": typeOfKey(key), "Cache-Control": "public, max-age=31536000, immutable" },
  });
});

// --- Towns ---
// The towns E-Laag covers. Dev saves the whole list at once, in its new order.

route("GET", "/v1/towns", async (_req, env) => {
  const [meta, rows] = await env.DB.batch([selectVersion(env.DB), selectTowns(env.DB)]);
  return json({ version: versionOf(meta), towns: toTowns(rows.results) });
});

const photosOfTowns = (towns: { logo?: string | null; cover?: string | null }[]) =>
  towns.flatMap((t) => [t.logo, t.cover].filter((u): u is string => !!u));

route("PUT", "/v1/towns", async (req, env) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const body = await readJson(req);
  if (body === null || typeof body !== "object") return json({ error: "bad_request" }, 400);
  const check = validateTowns((body as { towns?: unknown }).towns);
  if (!check.ok) return json({ error: "invalid", errors: check.errors }, 400);
  const { towns } = check;
  const old = await selectTowns(env.DB).all<TownRow>();
  // A town that still has places or events can't go: they'd point at nothing. Hiding it is fine.
  const keep = new Set(towns.map((t) => t.id));
  const removed = old.results.filter((r) => !keep.has(r.id));
  if (removed.length) {
    const marks = removed.map(() => "?").join(", ");
    const ids = removed.map((r) => r.id);
    const used = await env.DB.prepare(
      `SELECT area_id FROM places WHERE area_id IN (${marks}) UNION SELECT area_id FROM events WHERE area_id IN (${marks})`,
    )
      .bind(...ids, ...ids)
      .all<{ area_id: string }>();
    const first = removed.find((r) => used.results.some((u) => u.area_id === r.id));
    if (first) {
      return json(
        { error: "in_use", errors: { towns: `${first.name} still has places or events. Hide it instead, or move them first.` } },
        409,
      );
    }
  }
  // Replace the list and bump the version in one go, so E-Laag never sees half a save.
  const results = await env.DB.batch([
    env.DB.prepare("DELETE FROM towns"),
    ...towns.map((t, i) =>
      env.DB.prepare("INSERT INTO towns (id, name, logo, cover, shown, sort) VALUES (?, ?, ?, ?, ?, ?)").bind(
        t.id,
        t.name,
        t.logo ?? null,
        t.cover ?? null,
        t.shown ? 1 : 0,
        i,
      ),
    ),
    env.DB.prepare("UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'version'"),
    selectVersion(env.DB),
  ]);
  // Logos and covers the new list no longer uses are deleted, like photos removed from a place.
  const origin = new URL(req.url).origin;
  const kept = new Set(ownPhotoKeys(photosOfTowns(towns), origin));
  await forgetPhotos(env, ownPhotoKeys(photosOfTowns(old.results), origin).filter((k) => !kept.has(k)));
  const version = versionOf(results[results.length - 1]);
  await announceVersion(env, version);
  return json({ version, towns });
});

// --- Inquiries ---
// Anyone can send one (E-Laag's Report screen, later Overseer); only the owner can read them.

// Send limits: 5 per connection per hour, and 500 a day from everyone together, so a flood
// can't eat the free D1 allowance. The send log is kept for a day.
const SENDS_PER_IP = 5;
const SEND_WINDOW_MS = 60 * 60 * 1000;
const SENDS_PER_DAY = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

type InquiryRow = {
  id: string;
  source: string;
  kind: string;
  place_id: string | null;
  name: string;
  message: string;
  sent_at: number;
  done: number;
};

// A database row in the shape the apps use.
const inquiryJson = (r: InquiryRow) => ({
  id: r.id,
  source: r.source,
  kind: r.kind,
  ...(r.place_id ? { placeId: r.place_id } : {}),
  name: r.name,
  message: r.message,
  sentAt: new Date(r.sent_at).toISOString(),
  done: r.done === 1,
});

const randomTag = (n: number) => {
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
};

route("POST", "/v1/inquiries", async (req, env) => {
  const body = await readJson(req);
  if (body === null) return json({ error: "bad_request" }, 400);
  const check = validateInquiry(body);
  if (!check.ok) return json({ error: "invalid", errors: check.errors }, 400);

  const ip = req.headers.get("CF-Connecting-IP") ?? "local";
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10); // the UTC day, e.g. "2026-12-12"
  // Tidy up, then claim a send in one statement (like the sign-in limit), so a burst of
  // requests at the same moment can't all slip under the limits. The daily total is one
  // counter row, so even a refused send only reads a handful of rows.
  const [, , claim] = await env.DB.batch([
    env.DB.prepare("DELETE FROM inquiry_sends WHERE at < ?").bind(now - DAY_MS),
    env.DB.prepare("DELETE FROM inquiry_days WHERE day < ?").bind(day),
    env.DB.prepare(
      `INSERT INTO inquiry_sends (ip, at) SELECT ?1, ?2
       WHERE (SELECT COUNT(*) FROM inquiry_sends WHERE ip = ?1 AND at > ?3) < ?4
         AND COALESCE((SELECT n FROM inquiry_days WHERE day = ?5), 0) < ?6`,
    ).bind(ip, now, now - SEND_WINDOW_MS, SENDS_PER_IP, day, SENDS_PER_DAY),
    // Count the send only if the claim just above went in.
    env.DB.prepare(
      `INSERT INTO inquiry_days (day, n) SELECT ?, 1 WHERE changes() = 1
       ON CONFLICT (day) DO UPDATE SET n = n + 1`,
    ).bind(day),
  ]);
  if (claim.meta.changes !== 1) {
    // If this connection used its 5, say when its oldest send ages out of the hour.
    // Otherwise the daily total is full, and relief comes at the next UTC midnight.
    const recent = await env.DB.prepare("SELECT at FROM inquiry_sends WHERE ip = ? AND at > ? ORDER BY at")
      .bind(ip, now - SEND_WINDOW_MS)
      .all<{ at: number }>();
    const sends = recent.results;
    const freeAt =
      sends.length >= SENDS_PER_IP ? sends[sends.length - SENDS_PER_IP].at + SEND_WINDOW_MS : Date.parse(`${day}T00:00:00Z`) + DAY_MS;
    const retryAfter = Math.max(1, Math.ceil((freeAt - now) / 1000));
    const res = json({ error: "too_many", retryAfter }, 429);
    res.headers.set("Retry-After", String(retryAfter));
    return res;
  }

  const q = check.inquiry;
  const row: InquiryRow = {
    id: `inq-${now}-${randomTag(6)}`,
    source: q.source,
    kind: q.kind,
    place_id: q.placeId ?? null,
    name: q.name,
    message: q.message,
    sent_at: now,
    done: 0,
  };
  await env.DB.prepare(
    "INSERT INTO inquiries (id, source, kind, place_id, name, message, sent_at, done) VALUES (?, ?, ?, ?, ?, ?, ?, 0)",
  )
    .bind(row.id, row.source, row.kind, row.place_id, row.name, row.message, row.sent_at)
    .run();
  return json({ inquiry: inquiryJson(row) }, 201);
});

// Dev's stats corner: how many E-Laag installs there are and how many are open right now,
// plus how full the photo storage and the database are. Downloads stay 0 until the website
// that counts them exists.
route("GET", "/v1/stats", async (req, env) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const [counts, storage] = await Promise.all([countInstalls(env.DB, Date.now()), readStorage(env)]);
  const stats: Stats = {
    live: counts.live,
    installs: counts.installs,
    downloads: 0,
    storage,
    database: { bytes: counts.dbBytes, limitBytes: DATABASE_LIMIT_BYTES },
  };
  return json(stats);
});

// Up to 500 inquiries: open ones first (newest first), then done ones, so a burst of spam
// can't push real open reports out of the list.
route("GET", "/v1/inquiries", async (req, env) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const rows = await env.DB.prepare("SELECT * FROM inquiries ORDER BY done ASC, sent_at DESC, rowid DESC LIMIT 500").all<InquiryRow>();
  return json({ inquiries: rows.results.map(inquiryJson) });
});

// Marks one inquiry done (or open again).
route("PUT", "/v1/inquiries/:id", async (req, env, { id }) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const body = await readJson(req);
  const done = (body as { done?: unknown } | null)?.done;
  if (typeof done !== "boolean") return json({ error: "bad_request" }, 400);
  const row = await env.DB.prepare("UPDATE inquiries SET done = ? WHERE id = ? RETURNING *")
    .bind(done ? 1 : 0, id)
    .first<InquiryRow>();
  if (!row) return json({ error: "not_found" }, 404);
  return json({ inquiry: inquiryJson(row) });
});

// Deletes one inquiry for good. Only the message goes; the send-limit counts stay as they were.
route("DELETE", "/v1/inquiries/:id", async (req, env, { id }) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const row = await env.DB.prepare("DELETE FROM inquiries WHERE id = ? RETURNING id").bind(id).first();
  if (!row) return json({ error: "not_found" }, 404);
  return json({ ok: true });
});

// The owner's Online/Offline switch in Dev. It's not content, so the version stays as it is.
route("PUT", "/v1/presence", async (req, env) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const body = await readJson(req);
  const online = (body as { online?: unknown } | null)?.online;
  if (typeof online !== "boolean") return json({ error: "bad_request" }, 400);
  await env.DB.prepare(
    "INSERT INTO meta (key, value) VALUES ('dev_online', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  )
    .bind(online ? "1" : "0")
    .run();
  // Tell everyone watching right away. If that fails, the switch is still saved, and phones
  // catch up at their next check-in.
  try {
    await presenceLine(env).broadcast(online);
  } catch (err) {
    console.error(err);
  }
  return json({ online });
});

// There's one live line for everyone.
const presenceLine = (env: Env) => env.PRESENCE.get(env.PRESENCE.idFromName("dev"));

// Tells every open E-Laag the content just changed, so it can fetch it right away. If that
// fails, the save still stands, and phones catch up at their next check.
async function announceVersion(env: Env, version: number): Promise<void> {
  try {
    await presenceLine(env).announce(version);
  } catch (err) {
    console.error(err);
  }
}

// Opens a live line: E-Laag holds this while Home or Report is on show, and hears each flip of
// Dev's switch within about a second.
route("GET", "/v1/presence/live", async (req, env) => {
  if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ error: "upgrade_required" }, 426);
  const headers = new Headers(req.headers);
  const [online, version] = await Promise.all([readDevOnline(env.DB), readVersion(env.DB)]);
  headers.set("X-Dev-Online", online ? "1" : "0");
  headers.set("X-Content-Version", String(version));
  return presenceLine(env).fetch(new Request(req.url, { headers }));
});

async function dispatch(req: Request, env: Env): Promise<Response> {
  const path = new URL(req.url).pathname;
  const allowed: string[] = [];
  for (const r of routes) {
    const m = r.pattern.exec(path);
    if (!m) continue;
    allowed.push(r.method);
    if (r.method !== req.method) continue;
    let params: Record<string, string>;
    try {
      params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    } catch {
      return json({ error: "bad_request" }, 400); // a broken %-escape in the path
    }
    return r.handler(req, env, params);
  }
  // A known path with the wrong method is 405 (and says what would work); anything else is 404.
  if (allowed.length === 0) return json({ error: "not_found" }, 404);
  const res = json({ error: "method_not_allowed" }, 405);
  res.headers.set("Allow", allowed.join(", "));
  return res;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    // Anything unexpected (a database hiccup, a missing secret) still answers in JSON, so the
    // apps get an error they can read instead of Cloudflare's HTML error page.
    try {
      return await dispatch(req, env);
    } catch (err) {
      console.error(err);
      return json({ error: "server_error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
