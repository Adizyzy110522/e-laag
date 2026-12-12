// These tests exercise the real client, not the fake the other tests use.
jest.unmock("../api");

import { ApiError, createApi } from "../api";
import type { PlaceInput } from "../../../shared/places";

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
      expect(err.fieldErrors.images).toBe("Photos on this phone need uploading first. That comes with the backend.");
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
});
