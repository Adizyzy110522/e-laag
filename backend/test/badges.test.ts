import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const call = (path: string, init?: RequestInit) => exports.default.fetch(`https://api.test${path}`, init);

async function signIn(): Promise<string> {
  const res = await call("/v1/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "correct horse" }),
  });
  return `Bearer ${((await res.json()) as { token: string }).token}`;
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);
async function uploadLogo(auth: string): Promise<string> {
  const res = await call("/v1/photos", { method: "POST", headers: { "Content-Type": "image/png", Authorization: auth }, body: PNG });
  return ((await res.json()) as { url: string }).url;
}
const keyOf = (url: string) => url.split("/v1/photos/")[1];

const save = (badges: unknown, auth: string | null) =>
  call("/v1/badges", {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
    body: JSON.stringify({ badges }),
  });

const versionNow = async () => ((await (await call("/v1/version")).json()) as { version: number }).version;
type BadgeList = { version: number; badges: { areaId: string; shown: boolean; logo?: string }[] };
const list = async () => (await (await call("/v1/badges")).json()) as BadgeList;

describe("badges", () => {
  it("lists every town, shown, in the usual order before anything is saved", async () => {
    const body = await list();
    expect(body.version).toBe(await versionNow());
    expect(body.badges).toEqual([
      { areaId: "matalom", shown: true },
      { areaId: "bato", shown: true },
      { areaId: "hilongos", shown: true },
    ]);
  });

  it("saves the order, show/hide and logos, and bumps the version", async () => {
    const auth = await signIn();
    const logo = await uploadLogo(auth);
    const before = await versionNow();
    const badges = [
      { areaId: "hilongos", shown: true, logo },
      { areaId: "matalom", shown: false },
      { areaId: "bato", shown: true },
    ];
    const res = await save(badges, auth);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ version: before + 1, badges });
    expect(await list()).toEqual({ version: before + 1, badges });
    // And E-Laag gets them with everything else.
    const content = (await (await call("/v1/content")).json()) as { badges: unknown };
    expect(content.badges).toEqual(badges);
  });

  it("only the owner can save", async () => {
    expect((await save([], null)).status).toBe(401);
  });

  it("refuses a list missing a town, and changes nothing", async () => {
    const auth = await signIn();
    const before = await versionNow();
    const res = await save([{ areaId: "bato", shown: false }], auth);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("invalid");
    expect(await versionNow()).toBe(before);
    expect((await list()).badges[1]).toEqual({ areaId: "bato", shown: true });
  });

  it("refuses a body that isn't JSON", async () => {
    const res = await call("/v1/badges", { method: "PUT", headers: { Authorization: await signIn() }, body: "nope" });
    expect(res.status).toBe(400);
  });

  it("deletes a logo that was replaced or removed, and keeps others' pictures", async () => {
    const auth = await signIn();
    const old = await uploadLogo(auth);
    const next = await uploadLogo(auth);
    const picsum = "https://picsum.photos/x";
    const with_ = (logo: string) => [
      { areaId: "matalom", shown: true, logo },
      { areaId: "bato", shown: true, logo: picsum },
      { areaId: "hilongos", shown: true },
    ];
    expect((await save(with_(old), auth)).status).toBe(200);
    expect((await save(with_(next), auth)).status).toBe(200);
    expect(await env.PHOTOS.head(keyOf(old))).toBeNull();
    expect(await env.PHOTOS.head(keyOf(next))).not.toBeNull();
  });
});
