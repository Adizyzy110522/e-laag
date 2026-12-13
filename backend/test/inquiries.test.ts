import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

type Inquiry = {
  id: string;
  source: string;
  kind: string;
  placeId?: string;
  name: string;
  message: string;
  sentAt: string;
  done: boolean;
};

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

const send = (body: unknown, ip = "1.1.1.1", raw?: string) =>
  call("/v1/inquiries", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
    body: raw ?? JSON.stringify(body),
  });

const report = { source: "main", kind: "place_update", name: " Ana ", message: " Fee is now ₱60 ", placeId: "bato-1" };

describe("POST /v1/inquiries", () => {
  it("saves a report and answers with the tidy copy", async () => {
    const res = await send(report);
    expect(res.status).toBe(201);
    const { inquiry } = (await res.json()) as { inquiry: Inquiry };
    expect(inquiry).toMatchObject({
      source: "main",
      kind: "place_update",
      name: "Ana",
      message: "Fee is now ₱60",
      placeId: "bato-1",
      done: false,
    });
    expect(inquiry.id).toMatch(/^inq-\d{13}-[a-z0-9]{6}$/);
    expect(new Date(inquiry.sentAt).toISOString()).toBe(inquiry.sentAt);
  });

  it("rejects an invalid report with field errors, and a body that isn't JSON", async () => {
    const bad = await send({ ...report, message: "  " });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { errors: Record<string, string> }).errors.message).toBeTruthy();
    const raw = await send(undefined, "1.1.1.1", "not json");
    expect(raw.status).toBe(400);
    expect(await raw.json()).toEqual({ error: "bad_request" });
  });

  it("allows 5 sends an hour from one connection, and others still get through", async () => {
    for (let i = 0; i < 5; i++) expect((await send(report)).status).toBe(201);
    const sixth = await send(report);
    expect(sixth.status).toBe(429);
    const body = (await sixth.json()) as { error: string; retryAfter: number };
    expect(body.error).toBe("too_many");
    expect(body.retryAfter).toBeGreaterThan(0);
    expect(Number(sixth.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await send(report, "2.2.2.2")).status).toBe(201);
  });

  it("stops everyone after 500 sends in a (UTC) day, using one counter row", async () => {
    const today = new Date().toISOString().slice(0, 10);
    await env.DB.prepare("INSERT INTO inquiry_days (day, n) VALUES (?, 500)").bind(today).run();
    const res = await send(report, "3.3.3.3");
    expect(res.status).toBe(429);
    // Relief comes at the next UTC midnight, not in an hour.
    const midnight = Date.parse(`${today}T00:00:00Z`) + 86_400_000;
    const { retryAfter } = (await res.json()) as { retryAfter: number };
    expect(Math.abs(retryAfter - Math.ceil((midnight - Date.now()) / 1000))).toBeLessThan(5);
  });

  it("each saved send adds one to today's count, and refused ones don't", async () => {
    const today = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < 6; i++) await send(report);
    const row = await env.DB.prepare("SELECT n FROM inquiry_days WHERE day = ?").bind(today).first<{ n: number }>();
    expect(row?.n).toBe(5);
  });

  it("a refused send isn't saved", async () => {
    for (let i = 0; i < 6; i++) await send(report);
    const auth = await signIn();
    const list = (await (await call("/v1/inquiries", { headers: { Authorization: auth } })).json()) as {
      inquiries: Inquiry[];
    };
    expect(list.inquiries).toHaveLength(5);
  });
});

describe("GET /v1/inquiries", () => {
  it("needs the owner", async () => {
    expect((await call("/v1/inquiries")).status).toBe(401);
  });

  it("lists newest first", async () => {
    await send({ ...report, message: "first" });
    await new Promise((r) => setTimeout(r, 5));
    await send({ ...report, message: "second" }, "2.2.2.2");
    const auth = await signIn();
    const res = await call("/v1/inquiries", { headers: { Authorization: auth } });
    expect(res.status).toBe(200);
    const { inquiries } = (await res.json()) as { inquiries: Inquiry[] };
    expect(inquiries.map((i) => i.message)).toEqual(["second", "first"]);
  });
  it("lists open ones before done ones, so spam can't push real reports out of the 500", async () => {
    await send({ ...report, message: "older, still open" });
    await new Promise((r) => setTimeout(r, 5));
    const newer = (await (await send({ ...report, message: "newer, done" }, "2.2.2.2")).json()) as { inquiry: Inquiry };
    const auth = await signIn();
    await call(`/v1/inquiries/${newer.inquiry.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: auth },
      body: JSON.stringify({ done: true }),
    });
    const { inquiries } = (await (await call("/v1/inquiries", { headers: { Authorization: auth } })).json()) as {
      inquiries: Inquiry[];
    };
    expect(inquiries.map((i) => i.message)).toEqual(["older, still open", "newer, done"]);
  });
});

describe("PUT /v1/inquiries/:id", () => {
  const put = (id: string, body: unknown, auth: string | null) =>
    call(`/v1/inquiries/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
      body: JSON.stringify(body),
    });

  it("marks one done and back again", async () => {
    const { inquiry } = (await (await send(report)).json()) as { inquiry: Inquiry };
    const auth = await signIn();
    const res = await put(inquiry.id, { done: true }, auth);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { inquiry: Inquiry }).inquiry.done).toBe(true);
    const list = (await (await call("/v1/inquiries", { headers: { Authorization: auth } })).json()) as {
      inquiries: Inquiry[];
    };
    expect(list.inquiries[0].done).toBe(true);
    const back = await put(inquiry.id, { done: false }, auth);
    expect(((await back.json()) as { inquiry: Inquiry }).inquiry.done).toBe(false);
  });

  it("answers 404, 400 and 401 where it should", async () => {
    const { inquiry } = (await (await send(report)).json()) as { inquiry: Inquiry };
    const auth = await signIn();
    expect((await put("inq-nope", { done: true }, auth)).status).toBe(404);
    expect((await put(inquiry.id, { done: "yes" }, auth)).status).toBe(400);
    expect((await put(inquiry.id, { done: true }, null)).status).toBe(401);
  });
});

describe("DELETE /v1/inquiries/:id", () => {
  const del = (id: string, auth: string | null) =>
    call(`/v1/inquiries/${id}`, { method: "DELETE", headers: auth ? { Authorization: auth } : {} });
  const ids = async (auth: string) =>
    ((await (await call("/v1/inquiries", { headers: { Authorization: auth } })).json()) as { inquiries: Inquiry[] }).inquiries.map(
      (i) => i.id,
    );

  it("deletes one inquiry for good", async () => {
    const { inquiry } = (await (await send(report)).json()) as { inquiry: Inquiry };
    const auth = await signIn();
    const res = await del(inquiry.id, auth);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await ids(auth)).not.toContain(inquiry.id);
  });

  it("answers 404 and 401 where it should", async () => {
    const { inquiry } = (await (await send(report)).json()) as { inquiry: Inquiry };
    const auth = await signIn();
    expect((await del("nope", auth)).status).toBe(404);
    expect((await del(inquiry.id, null)).status).toBe(401);
    expect(await ids(auth)).toContain(inquiry.id);
  });
});
