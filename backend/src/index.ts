// E-Laag's API. Anyone can read places; only the signed-in owner can change them.
// Routing is a plain table of "METHOD path" → handler, to keep the Worker tiny.
import { validatePlace, type PlaceInput } from "../../shared/places";
import { checkToken, makeToken, verifyPassword } from "./auth";
import { newPlaceId } from "./ids";

export interface Env {
  DB: D1Database;
  TOKEN_SECRET: string;
  OWNER_PASSWORD_HASH: string;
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

route("GET", "/v1/version", async (_req, env) => json({ version: await readVersion(env.DB) }));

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
async function readPlace(req: Request): Promise<{ place: PlaceInput; sentImages: boolean } | { error: Response }> {
  const body = await readJson(req);
  if (body === null) return { error: json({ error: "bad_request" }, 400) };
  const check = validatePlace(body);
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
  const read = await readPlace(req);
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
  return json({ version: versionOf(v), place: { id, ...place } }, 201);
});

// Edits keep the place's id and its spot in the list (UPDATE, never delete-and-insert).
// Any `id` in the body is ignored: the id in the URL is the one that counts.
route("PUT", "/v1/places/:id", async (req, env, { id }) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;
  const read = await readPlace(req);
  if ("error" in read) return read.error;

  const { place } = read;
  // Dev v1 has no photo editing, so its edits leave `images` out. Keep the place's current
  // photos then, instead of wiping them. Sending `images` (even []) replaces them on purpose.
  if (!read.sentImages) {
    const row = await env.DB.prepare("SELECT data FROM places WHERE id = ?").bind(id).first<{ data: string }>();
    if (!row) return json({ error: "not_found" }, 404);
    const current = JSON.parse(row.data) as { images?: unknown };
    place.images = Array.isArray(current.images) ? (current.images as string[]) : [];
  }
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
  return json({ version: versionOf(v), place: { id, ...place } });
});

route("DELETE", "/v1/places/:id", async (req, env, { id }) => {
  const denied = await denyUnlessOwner(req, env);
  if (denied) return denied;

  const [deleted, , v] = await env.DB.batch([
    env.DB.prepare("DELETE FROM places WHERE id = ?").bind(id),
    bumpIfChanged(env.DB),
    selectVersion(env.DB),
  ]);
  if (deleted.meta.changes !== 1) return json({ error: "not_found" }, 404);
  return json({ version: versionOf(v) });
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
