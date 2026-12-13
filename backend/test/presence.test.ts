import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const call = (path: string, init?: RequestInit) => exports.default.fetch(`https://api.test${path}`, init);

async function signIn(): Promise<string> {
  const res = await call("/v1/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "correct horse" }),
  });
  expect(res.status).toBe(200);
  return `Bearer ${((await res.json()) as { token: string }).token}`;
}

const check = async () => (await (await call("/v1/version")).json()) as { version: number; devOnline: boolean };

const flip = (body: string, auth?: string) =>
  call("/v1/presence", {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
    body,
  });

describe("Dev's online switch", () => {
  it("version says Dev is offline until the switch is flipped", async () => {
    expect(await check()).toEqual({ version: 1, devOnline: false });
  });

  it("the owner can go online and back offline", async () => {
    const auth = await signIn();
    const on = await flip(JSON.stringify({ online: true }), auth);
    expect(on.status).toBe(200);
    expect(await on.json()).toEqual({ online: true });
    expect((await check()).devOnline).toBe(true);

    const off = await flip(JSON.stringify({ online: false }), auth);
    expect(await off.json()).toEqual({ online: false });
    expect((await check()).devOnline).toBe(false);
  });

  it("going online doesn't change the content version", async () => {
    const before = (await check()).version;
    await flip(JSON.stringify({ online: true }), await signIn());
    expect((await check()).version).toBe(before);
  });

  it("only the owner can flip it", async () => {
    const res = await flip(JSON.stringify({ online: true }));
    expect(res.status).toBe(401);
    expect((await check()).devOnline).toBe(false);
  });

  it("a bad body is refused and changes nothing", async () => {
    const auth = await signIn();
    for (const body of [JSON.stringify({ online: "yes" }), "{}", "nope"]) {
      const res = await flip(body, auth);
      expect(res.status, body).toBe(400);
    }
    expect((await check()).devOnline).toBe(false);
  });
});
