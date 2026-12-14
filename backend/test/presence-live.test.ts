import { exports } from "cloudflare:workers";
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

const version = async () => ((await (await call("/v1/version")).json()) as { version: number }).version;

const send = async (method: string, path: string, body?: unknown) =>
  call(path, {
    method,
    headers: { "Content-Type": "application/json", Authorization: await signIn() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const fiesta = {
  areaId: "bato",
  title: "Bato Town Fiesta",
  start: "2026-12-08",
  end: "2026-12-21",
  activities: [{ title: "Parade", date: "2026-12-10", time: "15:00", venue: "Plaza" }],
  sponsors: ["Globe"],
};

const flip = async (online: boolean) =>
  call("/v1/presence", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: await signIn() },
    body: JSON.stringify({ online }),
  });

// Opens a live line the way a phone would, and keeps every message it hears.
async function openLine(): Promise<{ ws: WebSocket; heard: string[] }> {
  const res = await call("/v1/presence/live", { headers: { Upgrade: "websocket" } });
  expect(res.status).toBe(101);
  const ws = res.webSocket!;
  const heard: string[] = [];
  ws.addEventListener("message", (e) => heard.push(String(e.data)));
  ws.accept();
  return { ws, heard };
}

// Waits (briefly) until the line has heard `n` messages.
async function hear(heard: string[], n: number): Promise<string[]> {
  for (let i = 0; i < 100 && heard.length < n; i++) await new Promise((r) => setTimeout(r, 10));
  return heard;
}

describe("the live line", () => {
  it("a plain request is told to upgrade", async () => {
    const res = await call("/v1/presence/live");
    expect(res.status).toBe(426);
    expect(await res.json()).toEqual({ error: "upgrade_required" });
  });

  it("the line sends the current status as soon as it opens", async () => {
    const first = await openLine();
    expect((await hear(first.heard, 1)).map((m) => JSON.parse(m))).toEqual([{ online: false, version: await version() }]);
    first.ws.close();

    await flip(true);
    const second = await openLine();
    expect(JSON.parse((await hear(second.heard, 1))[0])).toEqual({ online: true, version: await version() });
    second.ws.close();
  });

  it("a flip reaches every open line", async () => {
    const a = await openLine();
    const b = await openLine();
    await hear(a.heard, 1);
    await hear(b.heard, 1);
    await flip(true);
    expect((await hear(a.heard, 2))[1]).toBe('{"online":true}');
    expect((await hear(b.heard, 2))[1]).toBe('{"online":true}');
    a.ws.close();
    b.ws.close();
  });

  it("an event save reaches every open line with the new version", async () => {
    const a = await openLine();
    const b = await openLine();
    await hear(a.heard, 1);
    await hear(b.heard, 1);
    const res = await send("POST", "/v1/events", fiesta);
    const { version: v } = (await res.json()) as { version: number };
    expect(JSON.parse((await hear(a.heard, 2))[1])).toEqual({ version: v });
    expect(JSON.parse((await hear(b.heard, 2))[1])).toEqual({ version: v });
    a.ws.close();
    b.ws.close();
  });

  it("a towns save reaches the line", async () => {
    const line = await openLine();
    await hear(line.heard, 1);
    const towns = (await (await call("/v1/towns")).json()) as { towns: unknown[] };
    const res = await send("PUT", "/v1/towns", { towns: towns.towns });
    expect(res.status).toBe(200);
    const { version: v } = (await res.json()) as { version: number };
    expect(JSON.parse((await hear(line.heard, 2))[1])).toEqual({ version: v });
    line.ws.close();
  });

  it("a delete that matched nothing says nothing", async () => {
    const line = await openLine();
    await hear(line.heard, 1);
    expect((await send("DELETE", "/v1/events/no-such-event")).status).toBe(404);
    await new Promise((r) => setTimeout(r, 200));
    expect(line.heard).toHaveLength(1);
    line.ws.close();
  });

  it("ping gets pong", async () => {
    const line = await openLine();
    await hear(line.heard, 1);
    line.ws.send("ping");
    expect((await hear(line.heard, 2))[1]).toBe("pong");
    line.ws.close();
  });

  it("a line that sends anything other than ping is closed", async () => {
    const line = await openLine();
    await hear(line.heard, 1);
    const closed = new Promise<number | undefined>((r) => line.ws.addEventListener("close", (e) => r(e.code)));
    line.ws.send("hello?");
    expect(await closed).toBe(1008);
  });
});
