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

const write = (method: string, path: string, auth: string | null, body?: unknown) =>
  call(path, {
    method,
    headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

type EventBody = { id: string; title: string; images: string[]; activities: { image?: string }[] };
const list = async () => (await (await call("/v1/events")).json()) as { version: number; events: EventBody[] };
const version = async () => ((await (await call("/v1/version")).json()) as { version: number }).version;

const fiesta = {
  areaId: "bato",
  title: "Bato Town Fiesta",
  start: "2026-12-08",
  end: "2026-12-21",
  activities: [{ title: "Parade", date: "2026-12-10", time: "15:00", venue: "Plaza" }],
  sponsors: ["Globe"],
};

async function uploaded(auth: string): Promise<string> {
  const res = await call("/v1/photos", {
    method: "POST",
    headers: { "Content-Type": "image/jpeg", Authorization: auth },
    body: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]),
  });
  return ((await res.json()) as { url: string }).url;
}
const keyOf = (url: string) => url.split("/v1/photos/")[1];

describe("events", () => {
  it("anyone can read them; there are none at first", async () => {
    const body = await list();
    expect(body).toEqual({ version: await version(), events: [] });
  });

  it("writes need the owner", async () => {
    for (const [method, path] of [
      ["POST", "/v1/events"],
      ["PUT", "/v1/events/x"],
      ["DELETE", "/v1/events/x"],
    ] as const) {
      const res = await write(method, path, null, fiesta);
      expect(res.status).toBe(401);
    }
    expect((await list()).events).toHaveLength(0);
  });

  it("create, update and delete each bump the version by one", async () => {
    const auth = await signIn();
    const v0 = await version();

    const created = await write("POST", "/v1/events", auth, fiesta);
    expect(created.status).toBe(201);
    const c = (await created.json()) as { version: number; event: EventBody };
    expect(c.version).toBe(v0 + 1);
    expect(c.event.id).toMatch(/^bato-bato-town-fiesta-[0-9a-z]{4}$/);
    expect((await list()).events.map((e) => e.title)).toEqual(["Bato Town Fiesta"]);

    const updated = await write("PUT", `/v1/events/${c.event.id}`, auth, { ...fiesta, title: "Fiesta 2026" });
    expect(updated.status).toBe(200);
    const u = (await updated.json()) as { version: number; event: EventBody };
    expect(u.version).toBe(v0 + 2);
    expect(u.event).toMatchObject({ id: c.event.id, title: "Fiesta 2026" });

    const deleted = await write("DELETE", `/v1/events/${c.event.id}`, auth);
    expect(deleted.status).toBe(200);
    expect(((await deleted.json()) as { version: number }).version).toBe(v0 + 3);
    expect((await list()).events).toHaveLength(0);
  });

  it("rejects an invalid event with field errors", async () => {
    const res = await write("POST", "/v1/events", await signIn(), { ...fiesta, end: "2026-12-01" });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; errors: Record<string, string> };
    expect(body.error).toBe("invalid");
    expect(body.errors.end).toBeTruthy();
  });

  it("an unknown id is 404 and leaves the version alone", async () => {
    const auth = await signIn();
    const v0 = await version();
    expect((await write("PUT", "/v1/events/nope", auth, fiesta)).status).toBe(404);
    expect((await write("DELETE", "/v1/events/nope", auth)).status).toBe(404);
    expect(await version()).toBe(v0);
  });

  it("deletes photos the event no longer uses, and all of them with the event", async () => {
    const auth = await signIn();
    const cover = await uploaded(auth);
    const actPhoto = await uploaded(auth);
    const res = await write("POST", "/v1/events", auth, {
      ...fiesta,
      images: [cover],
      activities: [{ ...fiesta.activities[0], image: actPhoto }],
    });
    const { event } = (await res.json()) as { event: EventBody };

    // dropping the activity photo removes it from the bucket, the cover stays
    await write("PUT", `/v1/events/${event.id}`, auth, { ...fiesta, images: [cover] });
    expect(await env.PHOTOS.head(keyOf(actPhoto))).toBeNull();
    expect(await env.PHOTOS.head(keyOf(cover))).not.toBeNull();

    await write("DELETE", `/v1/events/${event.id}`, auth);
    expect(await env.PHOTOS.head(keyOf(cover))).toBeNull();
  });
});

describe("events: Home banner settings", () => {
  it("stores Dev's banner settings and hands them out, and a wrong value is refused", async () => {
    const auth = await signIn();
    const res = await write("POST", "/v1/events", auth, { ...fiesta, bannerHidden: true, bannerKeep: true });
    expect(res.status).toBe(201);
    const { id } = ((await res.json()) as { event: { id: string } }).event;
    const got = (await list()).events.find((e) => e.id === id) as unknown as { bannerHidden?: boolean; bannerKeep?: boolean };
    expect(got.bannerHidden).toBe(true);
    expect(got.bannerKeep).toBe(true);
    const bad = await write("PUT", `/v1/events/${id}`, auth, { ...fiesta, bannerKeep: "yes" });
    expect(bad.status).toBe(400);
  });
});
