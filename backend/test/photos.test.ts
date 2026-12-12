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

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

const upload = (bytes: Uint8Array, auth: string | null) =>
  call("/v1/photos", {
    method: "POST",
    headers: { "Content-Type": "image/jpeg", ...(auth ? { Authorization: auth } : {}) },
    body: bytes,
  });

const keyOf = (url: string) => url.split("/v1/photos/")[1];

async function uploaded(auth: string): Promise<string> {
  const res = await upload(JPEG, auth);
  expect(res.status).toBe(201);
  return ((await res.json()) as { url: string }).url;
}

describe("photos", () => {
  it("uploads a JPEG and serves it back to anyone, cached forever", async () => {
    const auth = await signIn();
    const url = await uploaded(auth);
    expect(url).toMatch(/^https:\/\/api\.test\/v1\/photos\/\d{13}-[a-z0-9]{8}\.jpg$/);
    const res = await call(new URL(url).pathname);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG);
  });

  it("only the owner can upload", async () => {
    expect((await upload(JPEG, null)).status).toBe(401);
  });

  // Logos are PNG so their see-through backgrounds survive.
  it("uploads a PNG and serves it back as a PNG", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);
    const res = await upload(png, await signIn());
    expect(res.status).toBe(201);
    const url = ((await res.json()) as { url: string }).url;
    expect(url).toMatch(/^https:\/\/api\.test\/v1\/photos\/\d{13}-[a-z0-9]{8}\.png$/);
    const back = await call(new URL(url).pathname);
    expect(back.status).toBe(200);
    expect(back.headers.get("Content-Type")).toBe("image/png");
    expect(new Uint8Array(await back.arrayBuffer())).toEqual(png);
  });

  it("refuses something that isn't a JPEG or a PNG", async () => {
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0]);
    const res = await upload(gif, await signIn());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "not_image" });
  });

  it("refuses a photo over 2 MB", async () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set([0xff, 0xd8, 0xff]);
    const res = await upload(big, await signIn());
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "too_large" });
  });

  it("answers 404 for keys that aren't ours or don't exist", async () => {
    for (const path of ["/v1/photos/..%2Fx", "/v1/photos/abc.png", "/v1/photos/0000000000000-aaaaaaaa.jpg"]) {
      expect((await call(path)).status).toBe(404);
    }
  });
});

describe("photo clean-up", () => {
  const picsum = "https://picsum.photos/x";
  const place = (images: string[]) => ({
    areaId: "bato",
    name: "Photo Test",
    category: "Resort",
    images,
    location: { lat: 10.3, lng: 124.79, address: "Bato" },
  });
  const send = (method: string, path: string, auth: string, body?: unknown) =>
    call(path, {
      method,
      headers: { "Content-Type": "application/json", Authorization: auth },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  async function setup() {
    const auth = await signIn();
    const a = await uploaded(auth);
    const b = await uploaded(auth);
    const res = await send("POST", "/v1/places", auth, place([a, b, picsum]));
    expect(res.status).toBe(201);
    const id = ((await res.json()) as { place: { id: string } }).place.id;
    return { auth, a, b, id };
  }

  it("deletes a photo the owner removed, and keeps the rest", async () => {
    const { auth, a, b, id } = await setup();
    expect((await send("PUT", `/v1/places/${id}`, auth, place([a, picsum]))).status).toBe(200);
    expect(await env.PHOTOS.get(keyOf(b))).toBeNull();
    expect(await env.PHOTOS.head(keyOf(a))).not.toBeNull();
  });

  it("deletes nothing when photos are left out or unchanged", async () => {
    const { auth, a, b, id } = await setup();
    const { images: _drop, ...noImages } = place([]);
    expect((await send("PUT", `/v1/places/${id}`, auth, noImages)).status).toBe(200);
    expect((await send("PUT", `/v1/places/${id}`, auth, place([a, b, picsum]))).status).toBe(200);
    expect(await env.PHOTOS.head(keyOf(a))).not.toBeNull();
    expect(await env.PHOTOS.head(keyOf(b))).not.toBeNull();
  });

  it("deletes the place's photos with the place", async () => {
    const { auth, a, b, id } = await setup();
    expect((await send("DELETE", `/v1/places/${id}`, auth)).status).toBe(200);
    expect(await env.PHOTOS.head(keyOf(a))).toBeNull();
    expect(await env.PHOTOS.head(keyOf(b))).toBeNull();
  });
});
