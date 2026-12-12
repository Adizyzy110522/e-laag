import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkToken, hashPassword, makeToken, verifyPassword } from "../src/auth";

const DAY = 24 * 60 * 60 * 1000;

describe("hash/verify", () => {
  it("accepts the right password and rejects others", async () => {
    const stored = await hashPassword("correct horse");
    // 40k keeps sign-in under the Workers Free 10 ms CPU limit.
    expect(stored).toMatch(/^pbkdf2\$40000\$[^$]+\$[^$]+$/);
    expect(await verifyPassword("correct horse", stored)).toBe(true);
    expect(await verifyPassword("wrong horse", stored)).toBe(false);
  });

  it("a malformed stored value is false", async () => {
    for (const bad of ["", "nope", "pbkdf2$100000$abc", "md5$1$a$b", "pbkdf2$x$a$b"]) {
      expect(await verifyPassword("correct horse", bad)).toBe(false);
    }
  });

  it("two hashes of the same password differ (salt)", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });
});

describe("hash iterations", () => {
  it("a hash made with another count still verifies, up to the Workers maximum", async () => {
    const strong = await hashPassword("pw", undefined, 100_000);
    expect(strong).toMatch(/^pbkdf2\$100000\$/);
    expect(await verifyPassword("pw", strong)).toBe(true);
    const tooMany = strong.replace("$100000$", "$100001$");
    expect(await verifyPassword("pw", tooMany)).toBe(false);
  });
});

describe("token", () => {
  const now = Date.UTC(2026, 11, 11);

  it("valid for 30 days, then expired", async () => {
    const { token, expiresAt } = await makeToken("s3cret-0123456789abc", now);
    expect(expiresAt).toBe(now + 30 * DAY);
    expect(await checkToken("s3cret-0123456789abc", `Bearer ${token}`, now)).toBe(true);
    expect(await checkToken("s3cret-0123456789abc", `Bearer ${token}`, expiresAt + 1)).toBe(false);
  });

  it("a changed signature character is rejected", async () => {
    const { token } = await makeToken("s3cret-0123456789abc", now);
    const last = token.at(-1) === "A" ? "B" : "A";
    expect(await checkToken("s3cret-0123456789abc", `Bearer ${token.slice(0, -1)}${last}`, now)).toBe(false);
  });

  it("a changed expiry is rejected", async () => {
    const { token, expiresAt } = await makeToken("s3cret-0123456789abc", now);
    const forged = token.replace(String(expiresAt), String(expiresAt + 365 * DAY));
    expect(await checkToken("s3cret-0123456789abc", `Bearer ${forged}`, now)).toBe(false);
  });

  it("an expiry spelled with leading zeros is rejected", async () => {
    const { token } = await makeToken("s3cret-0123456789abc", now);
    expect(await checkToken("s3cret-0123456789abc", `Bearer 00${token}`, now)).toBe(false);
  });

  it("a missing or too-short secret rejects every token without crashing", async () => {
    const { token } = await makeToken("s3cret-0123456789abc", now);
    expect(await checkToken("short", `Bearer ${token}`, now)).toBe(false);
    expect(await checkToken("", `Bearer ${token}`, now)).toBe(false);
    expect(await checkToken(undefined as unknown as string, `Bearer ${token}`, now)).toBe(false);
  });

  it("signed with another secret is rejected", async () => {
    const { token } = await makeToken("other-0123456789abcd", now);
    expect(await checkToken("s3cret-0123456789abc", `Bearer ${token}`, now)).toBe(false);
  });

  it("missing or garbage headers are rejected", async () => {
    for (const h of [null, "", "Bearer", "Bearer ", "Basic x", "Bearer garbage", "Bearer 1.%%%"]) {
      expect(await checkToken("s3cret-0123456789abc", h, now)).toBe(false);
    }
  });
});

const signIn = (password: unknown, ip = "1.1.1.1", raw?: string) =>
  exports.default.fetch("https://api.test/v1/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
    body: raw ?? JSON.stringify({ password }),
  });

describe("POST /v1/session", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("right password gives a 30-day token", async () => {
    const before = Date.now();
    const res = await signIn("correct horse");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string; expiresAt: number };
    expect(body.expiresAt - before).toBeGreaterThanOrEqual(30 * DAY - 5000);
    expect(body.expiresAt - before).toBeLessThanOrEqual(30 * DAY + 5000);
    expect(await checkToken("test-secret-0123456789", `Bearer ${body.token}`, Date.now())).toBe(true);
  });

  it("wrong password is 401", async () => {
    const res = await signIn("wrong");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "wrong_password" });
  });

  it("6th wrong try in 15 min is 429", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2026, 11, 11, 8));
    for (let i = 0; i < 5; i++) expect((await signIn("wrong", "10.0.0.1")).status).toBe(401);

    const blocked = await signIn("wrong", "10.0.0.1");
    expect(blocked.status).toBe(429);
    const body = (await blocked.json()) as { error: string; retryAfter: number };
    expect(body.error).toBe("too_many_attempts");
    expect(body.retryAfter).toBeGreaterThan(0);
    expect(body.retryAfter).toBeLessThanOrEqual(15 * 60);
    // Even the right password waits while blocked.
    expect((await signIn("correct horse", "10.0.0.1")).status).toBe(429);

    // Another IP is not affected.
    expect((await signIn("wrong", "10.0.0.2")).status).toBe(401);

    // After the window passes, IP A may try again.
    vi.setSystemTime(Date.UTC(2026, 11, 11, 8, 16));
    expect((await signIn("wrong", "10.0.0.1")).status).toBe(401);
  });

  it("wrong tries sent all at once still stop at 5", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => signIn("wrong", "10.0.0.9")));
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 401).length).toBe(5);
    expect(statuses.filter((s) => s === 429).length).toBe(7);
  });

  it("success clears that IP's failures", async () => {
    for (let i = 0; i < 4; i++) expect((await signIn("wrong")).status).toBe(401);
    expect((await signIn("correct horse")).status).toBe(200);
    for (let i = 0; i < 5; i++) expect((await signIn("wrong")).status).toBe(401);
  });

  it("bad body is 400", async () => {
    expect((await signIn(undefined, "1.1.1.1", "not json")).status).toBe(400);
    expect((await signIn(undefined, "1.1.1.1", "{}")).status).toBe(400);
    expect((await signIn(123)).status).toBe(400);
  });
});
