// These tests exercise the real client, not the fake the other tests use.
jest.unmock("../api");

import { ApiError, createApi } from "../api";
import type { PlaceInput } from "../../../shared/places";
import type { EventInput } from "../../../shared/events";

const BASE = "https://api.test";

// A fake fetch that answers every call with one canned reply, and remembers the calls.
function fakeFetch(status: number, body: unknown, raw?: string) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(raw ?? JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

const api = (f: typeof fetch, token: string | null = "tkn", timeoutMs?: number) =>
  createApi({ baseUrl: BASE, fetch: f, getToken: () => token, timeoutMs });

// Runs a call that should fail and hands back its ApiError.
async function failure(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    return e as ApiError;
  }
  throw new Error("expected the call to fail");
}

const input: PlaceInput = {
  areaId: "matalom",
  name: "Seaside",
  category: "Resort",
  images: [],
  location: { lat: 10.28, lng: 124.79, address: "Poblacion", landmark: "" },
  hours: [],
  openDays: [],
  amenities: [],
  facilities: [],
  fees: [],
  policies: [],
  contact: { phones: [] },
  verified: "",
};

describe("createApi", () => {
  it("signIn posts the password and returns the token", async () => {
    const { fn, calls } = fakeFetch(200, { token: "t1", expiresAt: 123 });
    await expect(api(fn, null).signIn("pw")).resolves.toEqual({ token: "t1", expiresAt: 123 });
    expect(calls[0].url).toBe(`${BASE}/v1/session`);
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.body).toBe(JSON.stringify({ password: "pw" }));
  });

  it("status codes map to error kinds", async () => {
    expect((await failure(api(fakeFetch(401, { error: "wrong_password" }).fn).signIn("x"))).kind).toBe(
      "wrong_password",
    );
    expect((await failure(api(fakeFetch(401, { error: "unauthorized" }).fn).deletePlace("a"))).kind).toBe(
      "unauthorized",
    );
    const limited = await failure(api(fakeFetch(429, { error: "too_many_attempts", retryAfter: 600 }).fn).signIn("x"));
    expect(limited.kind).toBe("rate_limited");
    expect(limited.retryAfter).toBe(600);
    const invalid = await failure(
      api(fakeFetch(400, { error: "invalid", errors: { name: "Name is required." } }).fn).createPlace(input),
    );
    expect(invalid.kind).toBe("invalid");
    expect(invalid.fieldErrors).toEqual({ name: "Name is required." });
    expect((await failure(api(fakeFetch(404, { error: "not_found" }).fn).deletePlace("a"))).kind).toBe("not_found");
    expect((await failure(api(fakeFetch(500, { error: "server_error" }).fn).listPlaces())).kind).toBe("server");
  });

  it("a reply that isn't JSON is a server error", async () => {
    expect((await failure(api(fakeFetch(200, null, "<html>oops</html>").fn).listPlaces())).kind).toBe("server");
  });

  it("a network failure or timeout is offline", async () => {
    const broken = jest.fn(async () => {
      throw new TypeError("Network request failed");
    }) as unknown as typeof fetch;
    expect((await failure(api(broken).listPlaces())).kind).toBe("offline");

    // A fetch that only ends when it's aborted, like a request that never gets an answer.
    const hangs = jest.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    ) as unknown as typeof fetch;
    expect((await failure(api(hangs, "tkn", 10).listPlaces())).kind).toBe("offline");
  });

  it("writes carry the token, and never send images unless asked", async () => {
    const { fn, calls } = fakeFetch(200, { version: 2, place: { id: "matalom-3", ...input } });
    const { images: _drop, ...noImages } = input;
    await api(fn).updatePlace("matalom-3", noImages as PlaceInput);
    expect(calls[0].url).toBe(`${BASE}/v1/places/matalom-3`);
    expect(calls[0].init.method).toBe("PUT");
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("Authorization")).toBe("Bearer tkn");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(calls[0].init.body))).not.toHaveProperty("images");

    await api(fn).deletePlace("a b/c");
    expect(calls[1].url).toBe(`${BASE}/v1/places/a%20b%2Fc`);
  });

  it("photos that only exist on this phone are never sent to the backend", async () => {
    const { fn, calls } = fakeFetch(200, { version: 2, place: { id: "x", ...input } });
    const local = { ...input, images: ["https://cdn.example.com/a.jpg", "file:///data/photos/b.jpg"] } as PlaceInput;
    for (const send of [() => api(fn).createPlace(local), () => api(fn).updatePlace("x", local)]) {
      const err = await send().catch((e) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect(err.kind).toBe("invalid");
      expect(err.fieldErrors.images).toBe("Some photos haven't uploaded yet. Please try saving again.");
    }
    expect(calls).toHaveLength(0);
  });

  it("createPlace returns the place the server made", async () => {
    const made = { id: "bato-x-0000", ...input, areaId: "bato" };
    const { fn, calls } = fakeFetch(201, { version: 2, place: made });
    await expect(api(fn).createPlace(input)).resolves.toEqual(made);
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].url).toBe(`${BASE}/v1/places`);
  });

  it("listPlaces returns version and places", async () => {
    const { fn } = fakeFetch(200, { version: 7, places: [] });
    await expect(api(fn).listPlaces()).resolves.toEqual({ version: 7, places: [] });
  });

  it("listInquiries asks the backend with the sign-in", async () => {
    const list = [{ id: "inq-1", source: "main", kind: "app_bug", name: "", message: "Hi", sentAt: "2026-12-12T00:00:00.000Z", done: false }];
    const { fn, calls } = fakeFetch(200, { inquiries: list });
    await expect(api(fn).listInquiries()).resolves.toEqual(list);
    expect(calls[0].url).toBe(`${BASE}/v1/inquiries`);
    expect(calls[0].init.method).toBe("GET");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer tkn");
  });

  it("setInquiryDone sends done to that inquiry", async () => {
    const { fn, calls } = fakeFetch(200, { inquiry: {} });
    await api(fn).setInquiryDone("inq-1", true);
    expect(calls[0].url).toBe(`${BASE}/v1/inquiries/inq-1`);
    expect(calls[0].init.method).toBe("PUT");
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ done: true });
  });

  it("deleteInquiry deletes that inquiry with the sign-in", async () => {
    const { fn, calls } = fakeFetch(200, { ok: true });
    await api(fn).deleteInquiry("inq-1");
    expect(calls[0].url).toBe(`${BASE}/v1/inquiries/inq-1`);
    expect(calls[0].init.method).toBe("DELETE");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer tkn");
  });

  it("deleteInquiry treats an already-deleted inquiry as done", async () => {
    await expect(api(fakeFetch(404, { error: "not_found" }).fn).deleteInquiry("inq-1")).resolves.toBeUndefined();
  });

  it("deleteInquiry still fails on a server error", async () => {
    await expect(api(fakeFetch(500, { error: "server" }).fn).deleteInquiry("inq-1")).rejects.toBeTruthy();
  });

  it("uploadPhoto sends the photo's bytes as a JPEG and returns its address", async () => {
    const { fn, calls } = fakeFetch(201, { url: "https://api.test/v1/photos/1-abcdefgh.jpg" });
    await expect(api(fn).uploadPhoto("file:///cache/p.jpg")).resolves.toBe("https://api.test/v1/photos/1-abcdefgh.jpg");
    expect(calls[0].url).toBe(`${BASE}/v1/photos`);
    expect(calls[0].init.method).toBe("POST");
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("image/jpeg");
    expect(headers.Authorization).toBe("Bearer tkn");
    expect(calls[0].init.body).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
  });

  it("uploadPhoto needs the sign-in, and a photo the backend refuses is 'invalid'", async () => {
    expect((await failure(api(fakeFetch(401, { error: "unauthorized" }).fn).uploadPhoto("file:///p.jpg"))).kind).toBe("unauthorized");
    expect((await failure(api(fakeFetch(413, { error: "too_large" }).fn).uploadPhoto("file:///p.jpg"))).kind).toBe("invalid");
    expect((await failure(api(fakeFetch(400, { error: "not_jpeg" }).fn).uploadPhoto("file:///p.jpg"))).kind).toBe("invalid");
    expect((await failure(api(fakeFetch(400, { error: "not_image" }).fn).uploadPhoto("file:///p.jpg"))).kind).toBe("invalid");
  });

  it("uploadPhoto labels a PNG logo as a PNG", async () => {
    const { fn, calls } = fakeFetch(201, { url: "https://api.test/v1/photos/1-abcdefgh.png" });
    await api(fn).uploadPhoto("file:///photos/logo.png");
    expect((calls[0].init.headers as Record<string, string>)["Content-Type"]).toBe("image/png");
  });

  it("listTowns reads the towns for anyone", async () => {
    const reply = { version: 7, towns: [{ id: "bato", name: "Bato", shown: true }] };
    const { fn, calls } = fakeFetch(200, reply);
    await expect(api(fn, null).listTowns()).resolves.toEqual(reply);
    expect(calls[0].url).toBe(`${BASE}/v1/towns`);
  });

  it("saveTowns sends the whole list, signed in", async () => {
    const towns = [{ id: "bato", name: "Bato", shown: false, logo: "https://api.test/v1/photos/1-abcdefgh.png", cover: "https://api.test/v1/photos/2-abcdefgh.jpg" }];
    const { fn, calls } = fakeFetch(200, { version: 8, towns });
    await expect(api(fn).saveTowns(towns)).resolves.toEqual({ version: 8, towns });
    expect(calls[0].url).toBe(`${BASE}/v1/towns`);
    expect(calls[0].init.method).toBe("PUT");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer tkn");
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ towns });
  });

  it("saveTowns refuses a logo or cover still on the phone, without calling the backend", async () => {
    for (const photo of [{ logo: "file:///photos/l.png" }, { cover: "file:///photos/c.jpg" }]) {
      const { fn, calls } = fakeFetch(200, {});
      const err = await failure(api(fn).saveTowns([{ id: "bato", name: "Bato", shown: true, ...photo }]));
      expect(err.kind).toBe("invalid");
      expect(err.fieldErrors).toEqual({ towns: "A photo hasn't uploaded yet. Please try saving again." });
      expect(calls).toHaveLength(0);
    }
  });

  it("saveTowns shows the backend's reason when a town can't be removed", async () => {
    const towns = { towns: "Bato still has places or events. Hide it instead, or move them first." };
    const err = await failure(api(fakeFetch(409, { error: "in_use", errors: towns }).fn).saveTowns([]));
    expect(err.kind).toBe("invalid");
    expect(err.fieldErrors).toEqual(towns);
  });

  it("photo uploads get a minute before giving up, not the usual 15 seconds", async () => {
    jest.useFakeTimers();
    try {
      let aborted = false;
      const stalled = jest.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_, reject) =>
            init.signal?.addEventListener("abort", () => {
              aborted = true;
              reject(new Error("aborted"));
            }),
          ),
      ) as unknown as typeof fetch;
      const up = api(stalled).uploadPhoto("file:///p.jpg").catch((e) => e);
      await jest.advanceTimersByTimeAsync(20_000);
      expect(aborted).toBe(false);
      await jest.advanceTimersByTimeAsync(41_000);
      const err = await up;
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).kind).toBe("offline");
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("event calls", () => {
  const ev: EventInput = {
    areaId: "bato",
    title: "Bato Fiesta",
    images: ["https://cdn.example.com/f.jpg"],
    start: "2026-12-20",
    end: "2026-12-22",
    details: "",
    activities: [{ title: "Parade", date: "2026-12-20", time: "08:00", venue: "Plaza", image: "https://cdn.example.com/p.jpg" }],
    partnerPlaceIds: [],
    sponsors: [],
  };

  it("listEvents reads version and events without the sign-in", async () => {
    const { fn, calls } = fakeFetch(200, { version: 4, events: [] });
    await expect(api(fn, null).listEvents()).resolves.toEqual({ version: 4, events: [] });
    expect(calls[0].url).toBe(`${BASE}/v1/events`);
    expect(calls[0].init.method).toBe("GET");
  });

  it("createEvent posts with the token and returns the event the server made", async () => {
    const made = { id: "bato-bato-fiesta-ab12", ...ev };
    const { fn, calls } = fakeFetch(201, { version: 5, event: made });
    await expect(api(fn).createEvent(ev)).resolves.toEqual(made);
    expect(calls[0].url).toBe(`${BASE}/v1/events`);
    expect(calls[0].init.method).toBe("POST");
    expect(new Headers(calls[0].init.headers).get("Authorization")).toBe("Bearer tkn");
    expect(JSON.parse(String(calls[0].init.body))).toEqual(ev);
  });

  it("updateEvent and deleteEvent go to that event's address", async () => {
    const { fn, calls } = fakeFetch(200, { version: 6, event: { id: "a b", ...ev } });
    await api(fn).updateEvent("a b", ev);
    expect(calls[0].url).toBe(`${BASE}/v1/events/a%20b`);
    expect(calls[0].init.method).toBe("PUT");
    await api(fn).deleteEvent("a b");
    expect(calls[1].url).toBe(`${BASE}/v1/events/a%20b`);
    expect(calls[1].init.method).toBe("DELETE");
    expect(new Headers(calls[1].init.headers).get("Authorization")).toBe("Bearer tkn");
  });

  it("an event the backend refuses comes back with its field errors", async () => {
    const err = await failure(
      api(fakeFetch(400, { error: "invalid", errors: { title: "Title is required." } }).fn).createEvent(ev),
    );
    expect(err.kind).toBe("invalid");
    expect(err.fieldErrors).toEqual({ title: "Title is required." });
  });

  it("event or activity photos still on this phone are never sent", async () => {
    const { fn, calls } = fakeFetch(200, {});
    const cover = { ...ev, images: ["file:///a.jpg"] };
    const activity = { ...ev, activities: [{ ...ev.activities[0], image: "file:///b.jpg" }] };
    for (const send of [() => api(fn).createEvent(cover), () => api(fn).updateEvent("x", activity)]) {
      const err = await send().catch((e) => e);
      expect(err.kind).toBe("invalid");
      expect(err.fieldErrors.images).toBe("Some photos haven't uploaded yet. Please try saving again.");
    }
    expect(calls).toHaveLength(0);
  });
});

describe("stats", () => {
  it("getStats reads /v1/stats, signed in", async () => {
    const reply = { live: 3, installs: 128, downloads: 0, storage: null, database: { bytes: 110592, limitBytes: 500_000_000 } };
    const { fn, calls } = fakeFetch(200, reply);
    await expect(api(fn).getStats()).resolves.toEqual(reply);
    expect(calls[0].url).toBe(`${BASE}/v1/stats`);
    expect(calls[0].init.method).toBe("GET");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer tkn");
  });
});

describe("Dev's online switch", () => {
  it("getPresence reads devOnline from the version check", async () => {
    const { fn, calls } = fakeFetch(200, { version: 3, devOnline: true });
    await expect(api(fn).getPresence()).resolves.toBe(true);
    expect(calls[0].url).toBe(`${BASE}/v1/version`);
  });

  it("getPresence treats an older backend as offline", async () => {
    await expect(api(fakeFetch(200, { version: 3 }).fn).getPresence()).resolves.toBe(false);
  });

  it("setPresence sends the owner's switch", async () => {
    const { fn, calls } = fakeFetch(200, { online: true });
    await expect(api(fn).setPresence(true)).resolves.toBe(true);
    expect(calls[0].url).toBe(`${BASE}/v1/presence`);
    expect(calls[0].init.method).toBe("PUT");
    expect(calls[0].init.body).toBe('{"online":true}');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer tkn");
  });
});
