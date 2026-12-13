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
    expect(await hear(first.heard, 1)).toEqual(['{"online":false}']);
    first.ws.close();

    await flip(true);
    const second = await openLine();
    expect((await hear(second.heard, 1))[0]).toBe('{"online":true}');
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
