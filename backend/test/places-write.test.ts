import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { makeToken } from "../src/auth";

type Body = { version: number; places: { id: string; name: string; areaId: string }[] };

const call = (path: string, init?: RequestInit) => exports.default.fetch(`https://api.test${path}`, init);

// Signs in with the test password and returns a ready-to-use Authorization header.
async function signIn(): Promise<string> {
  const res = await call("/v1/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "correct horse" }),
  });
  expect(res.status).toBe(200);
  return `Bearer ${((await res.json()) as { token: string }).token}`;
}

const write = (method: string, path: string, auth: string | null, body?: unknown, raw?: string) =>
  call(path, {
    method,
    headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });

const list = async () => (await (await call("/v1/places")).json()) as Body;

const minimal = {
  areaId: "bato",
  name: "Kuya's Grill",
  category: "Restaurant",
  location: { lat: 10.33, lng: 124.79, address: "Poblacion, Bato" },
};

describe("writes", () => {
  it("writes need a valid token", async () => {
    const other = await makeToken("not-the-secret-0123456789", Date.now());
    for (const auth of [null, "Bearer garbage", `Bearer ${other.token}`]) {
      for (const [method, path, body] of [
        ["POST", "/v1/places", minimal],
        ["PUT", "/v1/places/matalom-3", minimal],
        ["DELETE", "/v1/places/bato-4", undefined],
      ] as const) {
        const res = await write(method, path, auth, body);
        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ error: "unauthorized" });
      }
    }
    const after = await list();
    expect(after.version).toBe(1);
    expect(after.places).toHaveLength(24);
  });

  it("create", async () => {
    const res = await write("POST", "/v1/places", await signIn(), minimal);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { version: number; place: { id: string; name: string } };
    expect(body.version).toBe(2);
    expect(body.place.id).toMatch(/^bato-kuyas-grill-[0-9a-z]{4}$/);
    expect(body.place.name).toBe("Kuya's Grill");

    const after = await list();
    expect(after.version).toBe(2);
    expect(after.places).toHaveLength(25);
    expect(after.places.at(-1)).toEqual(body.place);
  });

  it("create invalid is 400 and changes nothing", async () => {
    const res = await write("POST", "/v1/places", await signIn(), {
      ...minimal,
      location: { lat: 10.33, lng: 124.79, address: " " },
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; errors: Record<string, string> };
    expect(body.error).toBe("invalid");
    expect(body.errors["location.address"]).toBeDefined();

    const after = await list();
    expect(after.version).toBe(1);
    expect(after.places).toHaveLength(24);
  });

  it("update keeps position and id", async () => {
    const res = await write("PUT", "/v1/places/matalom-3", await signIn(), {
      ...minimal,
      id: "hacked",
      areaId: "matalom",
      name: "Renamed Spot",
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { version: number; place: { id: string } };
    expect(body.version).toBe(2);
    expect(body.place.id).toBe("matalom-3");

    const after = await list();
    expect(after.version).toBe(2);
    expect(after.places).toHaveLength(24);
    expect(after.places[2].id).toBe("matalom-3");
    expect(after.places[2].name).toBe("Renamed Spot");
    expect(after.places.some((p) => p.id === "hacked")).toBe(false);
  });

  it("update without images keeps the place's photos", async () => {
    const before = (await list()) as unknown as { places: { id: string; images: string[] }[] };
    const photos = before.places[2].images;
    expect(photos.length).toBeGreaterThan(0);

    const auth = await signIn();
    const res = await write("PUT", "/v1/places/matalom-3", auth, { ...minimal, areaId: "matalom", name: "New name" });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { place: { images: string[] } }).place.images).toEqual(photos);
    const after = (await list()) as unknown as { places: { images: string[]; name: string }[] };
    expect(after.places[2].name).toBe("New name");
    expect(after.places[2].images).toEqual(photos);

    // Sending images on purpose still replaces them.
    await write("PUT", "/v1/places/matalom-3", auth, { ...minimal, areaId: "matalom", images: [] });
    expect(((await list()) as unknown as { places: { images: string[] }[] }).places[2].images).toEqual([]);
  });

  it("update unknown id is 404", async () => {
    const res = await write("PUT", "/v1/places/nowhere-1", await signIn(), minimal);
    expect(res.status).toBe(404);
    expect((await list()).version).toBe(1);
  });

  it("update invalid is 400 and changes nothing", async () => {
    const res = await write("PUT", "/v1/places/matalom-3", await signIn(), { ...minimal, amenities: ["jacuzzi"] });
    expect(res.status).toBe(400);
    const after = await list();
    expect(after.version).toBe(1);
    expect(after.places[2].name).not.toBe(minimal.name);
  });

  it("delete", async () => {
    const auth = await signIn();
    const res = await write("DELETE", "/v1/places/bato-4", auth);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ version: 2 });

    const after = await list();
    expect(after.places).toHaveLength(23);
    expect(after.places.some((p) => p.id === "bato-4")).toBe(false);

    expect((await write("DELETE", "/v1/places/bato-4", auth)).status).toBe(404);
    expect((await list()).version).toBe(2);
  });

  it("each write bumps the version once", async () => {
    const auth = await signIn();
    const created = (await (await write("POST", "/v1/places", auth, minimal)).json()) as { place: { id: string } };
    await write("PUT", `/v1/places/${created.place.id}`, auth, { ...minimal, name: "Again" });
    await write("DELETE", `/v1/places/${created.place.id}`, auth);
    expect((await list()).version).toBe(4);
  });

  it("bad JSON body is 400", async () => {
    const auth = await signIn();
    expect((await write("POST", "/v1/places", auth, undefined, "{nope")).status).toBe(400);
    expect((await write("PUT", "/v1/places/matalom-3", auth, undefined, "{nope")).status).toBe(400);
    expect((await list()).version).toBe(1);
  });
});
