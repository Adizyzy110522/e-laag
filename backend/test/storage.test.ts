import { describe, expect, it } from "vitest";
import { readStorage } from "../src/storage";

const NOW = Date.parse("2026-12-13T12:00:00Z");
const SECRETS = { CF_ANALYTICS_TOKEN: "tok-123", CF_ACCOUNT_ID: "acct-9" };

type Seen = { url: string; init: RequestInit };

// A stand-in for fetch: it remembers what was asked and gives back a canned answer.
function fakeFetch(answer: () => Response | Promise<Response>) {
  const seen: Seen[] = [];
  const doFetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(url), init: init ?? {} });
    return answer();
  }) as typeof fetch;
  return { doFetch, seen };
}

const group = (bucketName: string, datetime: string, payloadSize: number, metadataSize: number, objectCount: number) => ({
  max: { payloadSize, metadataSize, objectCount },
  dimensions: { bucketName, datetime },
});

const answerWith = (groups: unknown[]) =>
  Response.json({ data: { viewer: { accounts: [{ r2StorageAdaptiveGroups: groups }] } }, errors: null });

describe("readStorage", () => {
  it("gives null without asking Cloudflare when a secret is missing", async () => {
    const { doFetch, seen } = fakeFetch(() => answerWith([]));
    expect(await readStorage({}, doFetch, NOW)).toBeNull();
    expect(await readStorage({ CF_ANALYTICS_TOKEN: "t" }, doFetch, NOW)).toBeNull();
    expect(await readStorage({ CF_ACCOUNT_ID: "a" }, doFetch, NOW)).toBeNull();
    expect(seen).toEqual([]);
  });

  it("posts one GraphQL query with the token, the account and a since-time 48 hours back", async () => {
    const { doFetch, seen } = fakeFetch(() => answerWith([]));
    await readStorage(SECRETS, doFetch, NOW);
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toBe("https://api.cloudflare.com/client/v4/graphql");
    expect(seen[0].init.method).toBe("POST");
    expect(new Headers(seen[0].init.headers).get("Authorization")).toBe("Bearer tok-123");
    const body = JSON.parse(String(seen[0].init.body));
    expect(body.query).toContain("r2StorageAdaptiveGroups");
    expect(body.variables.account).toBe("acct-9");
    expect(body.variables.since).toBe(new Date(NOW - 48 * 3600_000).toISOString());
  });

  it("takes each bucket's newest reading, largest bucket first", async () => {
    const { doFetch } = fakeFetch(() =>
      answerWith([
        group("e-laag-photos", "2026-12-13T11:00:00Z", 300, 10, 7),
        group("cazmirecreates", "2026-12-13T10:30:00Z", 5000, 40, 90),
        group("e-laag-photos", "2026-12-13T09:00:00Z", 100, 5, 3),
        group("cazmirecreates", "2026-12-12T10:30:00Z", 4000, 30, 80),
      ]),
    );
    expect(await readStorage(SECRETS, doFetch, NOW)).toEqual({
      limitBytes: 10_000_000_000,
      measuredAt: "2026-12-13T11:00:00Z",
      buckets: [
        { name: "cazmirecreates", bytes: 5040, objects: 90 },
        { name: "e-laag-photos", bytes: 310, objects: 7 },
      ],
    });
  });

  it("gives an empty reading when Cloudflare has no groups yet", async () => {
    const { doFetch } = fakeFetch(() => answerWith([]));
    expect(await readStorage(SECRETS, doFetch, NOW)).toEqual({ limitBytes: 10_000_000_000, measuredAt: null, buckets: [] });
  });

  it("gives null on an HTTP error", async () => {
    const { doFetch } = fakeFetch(() => new Response("nope", { status: 500 }));
    expect(await readStorage(SECRETS, doFetch, NOW)).toBeNull();
  });

  it("gives null when Cloudflare answers 200 with errors (say, the token lacks permission)", async () => {
    const { doFetch } = fakeFetch(() =>
      Response.json({ data: null, errors: [{ message: "not authorized for that account" }] }),
    );
    expect(await readStorage(SECRETS, doFetch, NOW)).toBeNull();
  });

  it("gives null when fetch throws", async () => {
    const { doFetch } = fakeFetch(() => {
      throw new Error("offline");
    });
    expect(await readStorage(SECRETS, doFetch, NOW)).toBeNull();
  });

  it("gives null for a body of the wrong shape", async () => {
    for (const body of [{}, { data: { viewer: { accounts: [] } } }, { data: { viewer: { accounts: [{ r2StorageAdaptiveGroups: [{ max: {} }] }] } } }]) {
      const { doFetch } = fakeFetch(() => Response.json(body));
      expect(await readStorage(SECRETS, doFetch, NOW)).toBeNull();
    }
    const { doFetch } = fakeFetch(() => new Response("not json"));
    expect(await readStorage(SECRETS, doFetch, NOW)).toBeNull();
  });
});
