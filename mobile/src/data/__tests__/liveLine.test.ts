import { API_URL } from "../../services/api";
import { LIVE, startLine, type LineDeps, type WebSocketLike } from "../liveLine";
import type { NetworkKind } from "../updatesLogic";

// A pretend socket the test can open, talk through and drop.
type FakeSocket = WebSocketLike & { url: string; sent: string[]; closed: boolean; closeCalls: number; opened: boolean; open(): void; hear(data: string): void; drop(): void };

function fakes(kind: NetworkKind = "wifi") {
  const sockets: FakeSocket[] = [];
  const watchers: ((k: NetworkKind) => void)[] = [];
  const net = { kind };
  const deps: LineDeps = {
    connect: (url) => {
      const s: FakeSocket = {
        url,
        sent: [],
        closed: false,
        closeCalls: 0,
        opened: false,
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
        send: (d) => void s.sent.push(d),
        // Like Android: closing before the handshake finishes does nothing.
        close: () => {
          s.closeCalls++;
          if (s.opened) s.closed = true;
        },
        open: () => {
          s.opened = true;
          s.onopen?.();
        },
        hear: (data) => s.onmessage?.({ data }),
        drop: () => s.onclose?.(),
      };
      sockets.push(s);
      return s;
    },
    getNetwork: async () => net.kind,
    watchNetwork: (cb) => {
      watchers.push(cb);
      return () => watchers.splice(watchers.indexOf(cb), 1);
    },
  };
  const setNetwork = (k: NetworkKind) => {
    net.kind = k;
    [...watchers].forEach((w) => w(k));
  };
  return { deps, sockets, watchers, setNetwork };
}

// Lets the line's little awaits (the network check) run.
const settle = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("opens the live address over a secure socket", async () => {
  const f = fakes();
  startLine(() => {}, f.deps);
  await settle();
  expect(f.sockets[0].url).toBe(`${API_URL.replace(/^https/, "wss")}/v1/presence/live`);
});

it("passes each status it hears", async () => {
  const f = fakes();
  const heard: boolean[] = [];
  startLine((v) => heard.push(v), f.deps);
  await settle();
  const s = f.sockets[0];
  s.open();
  s.hear('{"online":true}');
  s.hear("pong");
  s.hear("not json");
  s.hear('{"online":"yes"}');
  s.hear('{"online":false}');
  expect(heard).toEqual([true, false]);
});

it("pings every 30 seconds while open", async () => {
  const f = fakes();
  startLine(() => {}, f.deps);
  await settle();
  f.sockets[0].open();
  jest.advanceTimersByTime(LIVE.pingMs * 2);
  expect(f.sockets[0].sent).toEqual(["ping", "ping"]);
});

it("reconnects on the slowing waits", async () => {
  const f = fakes();
  startLine(() => {}, f.deps);
  await settle();
  const waits = [1000, 2000, 4000];
  for (const [i, wait] of waits.entries()) {
    f.sockets[i].drop();
    jest.advanceTimersByTime(wait - 1);
    await settle();
    expect(f.sockets).toHaveLength(i + 1);
    jest.advanceTimersByTime(1);
    await settle();
    expect(f.sockets).toHaveLength(i + 2);
  }
});

it("a line cut soon after it opens keeps slowing down, even though it heard the status", async () => {
  const f = fakes();
  startLine(() => {}, f.deps);
  await settle();
  for (const [i, wait] of [1000, 2000, 4000].entries()) {
    const s = f.sockets[i];
    s.open();
    s.hear('{"online":true}');
    s.drop();
    jest.advanceTimersByTime(wait - 1);
    await settle();
    expect(f.sockets).toHaveLength(i + 1);
    jest.advanceTimersByTime(1);
    await settle();
    expect(f.sockets).toHaveLength(i + 2);
  }
});

it("a line that stays up a while starts the waits over", async () => {
  const f = fakes();
  startLine(() => {}, f.deps);
  await settle();
  f.sockets[0].drop();
  jest.advanceTimersByTime(1000);
  await settle();
  f.sockets[1].drop();
  jest.advanceTimersByTime(2000);
  await settle();
  // This one stays up long enough to count as working.
  f.sockets[2].open();
  jest.advanceTimersByTime(LIVE.stableMs);
  f.sockets[2].drop();
  jest.advanceTimersByTime(1000);
  await settle();
  expect(f.sockets).toHaveLength(4);
});

it("never waits longer than a minute between tries", () => {
  expect(Math.max(...LIVE.backoffMs)).toBe(60_000);
  expect(LIVE.backoffMs[0]).toBe(1000);
});

it("waits for the network instead of retrying with no internet", async () => {
  const f = fakes("none");
  startLine(() => {}, f.deps);
  await settle();
  jest.advanceTimersByTime(5 * 60_000);
  await settle();
  expect(f.sockets).toHaveLength(0);
  f.setNetwork("wifi");
  await settle();
  expect(f.sockets).toHaveLength(1);
});

it("stop closes the line and cancels any pending retry", async () => {
  const f = fakes();
  const stop = startLine(() => {}, f.deps);
  await settle();
  f.sockets[0].open();
  stop();
  expect(f.sockets[0].closed).toBe(true);
  f.sockets[0].drop();
  jest.advanceTimersByTime(120_000);
  await settle();
  expect(f.sockets).toHaveLength(1);
  expect(f.sockets[0].sent).toEqual([]);
});

it("a line stopped while still connecting is closed once it opens, and never pings", async () => {
  const f = fakes();
  const heard: boolean[] = [];
  const stop = startLine((v) => heard.push(v), f.deps);
  await settle();
  const s = f.sockets[0];
  stop(); // before the handshake: on Android this close does nothing
  s.open(); // the handshake finishes anyway
  s.hear('{"online":true}');
  expect(s.closed).toBe(true);
  jest.advanceTimersByTime(LIVE.pingMs * 3);
  expect(s.sent).toEqual([]);
  expect(heard).toEqual([]);
});

it("an old line opening late can't leave a ping running", async () => {
  const f = fakes();
  startLine(() => {}, f.deps);
  await settle();
  const old = f.sockets[0];
  old.drop(); // gave up on it; a new one is tried
  jest.advanceTimersByTime(1000);
  await settle();
  const fresh = f.sockets[1];
  fresh.open();
  old.open(); // the old handshake finishes late
  expect(old.closed).toBe(true);
  fresh.drop();
  jest.advanceTimersByTime(LIVE.pingMs * 2);
  expect(old.sent).toEqual([]);
  expect(fresh.sent).toEqual([]);
});
