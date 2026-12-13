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
async function upload(auth: string): Promise<string> {
  const res = await call("/v1/photos", { method: "POST", headers: { "Content-Type": "image/png", Authorization: auth }, body: PNG });
  return ((await res.json()) as { url: string }).url;
}
const keyOf = (url: string) => url.split("/v1/photos/")[1];

type Town = { id: string; name: string; shown: boolean; logo?: string; cover?: string };
type TownList = { version: number; towns: Town[] };

const send = (method: string, path: string, body: unknown, auth: string | null) =>
  call(path, {
    method,
    headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
    body: JSON.stringify(body),
  });
const save = (towns: unknown, auth: string | null) => send("PUT", "/v1/towns", { towns }, auth);
const listTowns = async () => (await (await call("/v1/towns")).json()) as TownList;
const versionNow = async () => ((await (await call("/v1/version")).json()) as { version: number }).version;

const ORIGINAL: Town[] = [
  { id: "matalom", name: "Matalom", shown: true },
  { id: "bato", name: "Bato", shown: true },
  { id: "hilongos", name: "Hilongos", shown: true },
];
const TABANGO: Town = { id: "tabango", name: "Tabango", shown: false };

const fiesta = { areaId: "tabango", title: "Tabango Fiesta", start: "2026-12-08", end: "2026-12-09" };

describe("towns", () => {
  it("lists the three first towns, shown, in their usual order", async () => {
    expect((await listTowns()).towns).toEqual(ORIGINAL);
  });

  it("carries the saved badges over when the towns table is made", async () => {
    // Rebuild the towns table from badges, as the 0006 migration does on the live database.
    await env.DB.prepare("DROP TABLE towns").run();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO badges (area_id, logo, shown, sort) VALUES ('hilongos', 'https://x/h.png', 1, 0)"),
      env.DB.prepare("INSERT INTO badges (area_id, logo, shown, sort) VALUES ('matalom', NULL, 0, 1)"),
    ]);
    const migration = env.TEST_MIGRATIONS.find((m) => m.name.startsWith("0006"));
    expect(migration).toBeTruthy();
    for (const q of migration!.queries) await env.DB.prepare(q).run();
    expect((await listTowns()).towns).toEqual([
      { id: "hilongos", name: "Hilongos", shown: true, logo: "https://x/h.png" },
      { id: "matalom", name: "Matalom", shown: false },
      { id: "bato", name: "Bato", shown: true },
    ]);
  });

  it("only the owner can save", async () => {
    expect((await save(ORIGINAL, null)).status).toBe(401);
  });

  it("adds a town, hidden, at the end, and bumps the version", async () => {
    const auth = await signIn();
    const before = await versionNow();
    const res = await save([...ORIGINAL, TABANGO], auth);
    expect(res.status).toBe(200);
    const body = (await res.json()) as TownList;
    expect(body.version).toBe(before + 1);
    expect(await listTowns()).toEqual({ version: before + 1, towns: [...ORIGINAL, TABANGO] });
  });

  it("refuses a town that isn't in the catalogue, and changes nothing", async () => {
    const auth = await signIn();
    const before = await versionNow();
    const res = await save([...ORIGINAL, { id: "cebu", name: "Cebu", shown: true }], auth);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("invalid");
    expect(await versionNow()).toBe(before);
  });

  it("refuses a body that isn't JSON", async () => {
    const auth = await signIn();
    const res = await call("/v1/towns", { method: "PUT", headers: { "Content-Type": "application/json", Authorization: auth }, body: "{" });
    expect(res.status).toBe(400);
  });

  it("won't remove a town that still has places", async () => {
    const auth = await signIn();
    const res = await save([ORIGINAL[0], ORIGINAL[2]], auth);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "in_use",
      errors: { towns: "Bato still has places or events. Hide it instead, or move them first." },
    });
    expect((await listTowns()).towns).toEqual(ORIGINAL);
  });

  it("won't remove a town that only has an event", async () => {
    const auth = await signIn();
    await save([...ORIGINAL, TABANGO], auth);
    expect((await send("POST", "/v1/events", fiesta, auth)).status).toBe(201);
    const res = await save(ORIGINAL, auth);
    expect(res.status).toBe(409);
    expect(((await res.json()) as { errors: { towns: string } }).errors.towns).toMatch(/^Tabango still has/);
  });

  it("removes an empty town", async () => {
    const auth = await signIn();
    await save([...ORIGINAL, TABANGO], auth);
    expect((await save(ORIGINAL, auth)).status).toBe(200);
    expect((await listTowns()).towns).toEqual(ORIGINAL);
  });

  it("deletes a logo or cover that was replaced or removed, and keeps ones still used", async () => {
    const auth = await signIn();
    const [logo1, logo2, cover] = [await upload(auth), await upload(auth), await upload(auth)];
    await save([{ ...ORIGINAL[0], logo: logo1, cover }, ORIGINAL[1], ORIGINAL[2]], auth);
    // Reorder and replace the logo: the old logo goes, the cover stays.
    await save([ORIGINAL[2], { ...ORIGINAL[0], logo: logo2, cover }, ORIGINAL[1]], auth);
    expect(await env.PHOTOS.get(keyOf(logo1))).toBeNull();
    expect(await env.PHOTOS.get(keyOf(logo2))).not.toBeNull();
    expect(await env.PHOTOS.get(keyOf(cover))).not.toBeNull();
    // Take the cover off: it goes too.
    await save([ORIGINAL[2], { ...ORIGINAL[0], logo: logo2 }, ORIGINAL[1]], auth);
    expect(await env.PHOTOS.get(keyOf(cover))).toBeNull();
  });

  it("the old badges address is gone", async () => {
    expect((await call("/v1/badges")).status).toBe(404);
  });
});

describe("content carries the towns", () => {
  it("has every town, and the old badges shape for older apps", async () => {
    const auth = await signIn();
    await save([TABANGO, { ...ORIGINAL[1], shown: false, logo: "https://x/b.png" }, ORIGINAL[0], ORIGINAL[2]], auth);
    const body = (await (await call("/v1/content")).json()) as { towns: Town[]; badges: unknown[] };
    expect(body.towns).toEqual([TABANGO, { ...ORIGINAL[1], shown: false, logo: "https://x/b.png" }, ORIGINAL[0], ORIGINAL[2]]);
    expect(body.badges).toEqual([
      { areaId: "bato", shown: false, logo: "https://x/b.png" },
      { areaId: "matalom", shown: true },
      { areaId: "hilongos", shown: true },
    ]);
  });
});

describe("places and events must be in a listed town", () => {
  const place = { areaId: "tabango", name: "Kuya's Grill", category: "Restaurant", location: { lat: 11.3, lng: 124.0, address: "Tabango" } };

  it("refuses a town that isn't listed yet, then accepts it once added, even hidden", async () => {
    const auth = await signIn();
    const no = await send("POST", "/v1/places", place, auth);
    expect(no.status).toBe(400);
    expect(((await no.json()) as { errors: Record<string, string> }).errors.areaId).toBe("Unknown town.");
    const noEvent = await send("POST", "/v1/events", fiesta, auth);
    expect(((await noEvent.json()) as { errors: Record<string, string> }).errors.areaId).toBe("Unknown town.");
    await save([...ORIGINAL, TABANGO], auth);
    expect((await send("POST", "/v1/places", place, auth)).status).toBe(201);
    expect((await send("POST", "/v1/events", fiesta, auth)).status).toBe(201);
  });
});
