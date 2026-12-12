// Password checks and sign-in tokens for the owner. WebCrypto only, so the same code runs
// inside the Worker and in Node (the hash-password script and the test config).

// PBKDF2 rounds for new hashes. 40k takes about 6 ms, which keeps sign-in inside the
// Workers Free plan's 10 ms CPU limit per request. Each hash records its own count, so
// this can be raised later without breaking an existing password.
const ITERATIONS = 40_000;
const MAX_ITERATIONS = 100_000; // the most Workers allows
const TOKEN_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const enc = new TextEncoder();

// --- base64 helpers (no Buffer in Workers) ---

function toB64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(s: string): Uint8Array {
  const raw = atob(s);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const toB64Url = (bytes: Uint8Array) => toB64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// Decodes base64url, or returns null if it isn't valid. It also insists the text is the one
// canonical spelling of those bytes, so a tweaked last character can't sneak through.
function fromB64Url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    const bytes = fromB64(s.replace(/-/g, "+").replace(/_/g, "/"));
    return toB64Url(bytes) === s ? bytes : null;
  } catch {
    return null;
  }
}

// Compares two byte arrays in time that doesn't depend on where they differ.
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// --- passwords ---

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

// Turns a password into "pbkdf2$<rounds>$<salt>$<hash>", safe to keep as a Worker secret.
export async function hashPassword(password: string, salt?: Uint8Array, iterations = ITERATIONS): Promise<string> {
  const s = salt ?? crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, s, iterations);
  return `pbkdf2$${iterations}$${toB64(s)}$${toB64(hash)}`;
}

// True only if `password` matches the stored hash. A damaged stored value is simply "no".
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2" || !/^\d+$/.test(parts[1])) return false;
  const iterations = Number(parts[1]);
  if (iterations < 1 || iterations > MAX_ITERATIONS) return false;
  let salt: Uint8Array;
  let want: Uint8Array;
  try {
    salt = fromB64(parts[2]);
    want = fromB64(parts[3]);
  } catch {
    return false;
  }
  if (salt.length === 0 || want.length !== 32) return false;
  return sameBytes(await pbkdf2(password, salt, iterations), want);
}

// --- tokens ---

const hmacKey = (secret: string, use: "sign" | "verify") =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [use]);

// A token is "<expiresAt>.<signature>". Only someone with TOKEN_SECRET can make the signature,
// and changing the expiry breaks it.
export async function makeToken(secret: string, now: number): Promise<{ token: string; expiresAt: number }> {
  const expiresAt = now + TOKEN_DAYS * DAY_MS;
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), enc.encode(`owner:${expiresAt}`));
  return { token: `${expiresAt}.${toB64Url(new Uint8Array(sig))}`, expiresAt };
}

// Checks an Authorization header ("Bearer <token>"): signed by us and not yet expired.
export async function checkToken(secret: string, header: string | null, now: number): Promise<boolean> {
  // No secret set (e.g. right after a first deploy): nothing counts as signed in. Without
  // this, anyone could sign a token with an empty key themselves.
  if (typeof secret !== "string" || secret.length < 16) return false;
  if (!header?.startsWith("Bearer ")) return false;
  const parts = header.slice("Bearer ".length).split(".");
  if (parts.length !== 2 || !/^\d+$/.test(parts[0])) return false;
  const expiresAt = Number(parts[0]);
  if (String(expiresAt) !== parts[0]) return false; // one spelling per token, e.g. no leading zeros
  const sig = fromB64Url(parts[1]);
  if (!sig || !(expiresAt > now)) return false;
  return crypto.subtle.verify("HMAC", await hmacKey(secret, "verify"), sig, enc.encode(`owner:${expiresAt}`));
}
