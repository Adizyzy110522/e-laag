import { API_URL } from "../services/api";
import { networkKind, type NetworkKind } from "./updatesLogic";

// Tunables for the live line to Dev's Online/Offline switch. Every open costs one request on
// the backend's free plan, so drops are retried on slowing waits, never in a tight loop.
export const LIVE = {
  pingMs: 30_000, // keeps phone networks from cutting a quiet line; the backend answers by itself
  graceMs: 2_000, // a line stays this long after the last screen leaves (Home → Report reuses it)
  stableMs: 30_000, // a line that stays up this long counts as working, and the waits start over
  backoffMs: [1000, 2000, 4000, 8000, 16000, 32000, 60000],
} as const;

/** The bits of a WebSocket the line uses, so tests can hand in a pretend one. */
export type WebSocketLike = {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
};

export type LineDeps = {
  connect(url: string): WebSocketLike;
  getNetwork(): Promise<NetworkKind>;
  watchNetwork(cb: (k: NetworkKind) => void): () => void;
};

const LIVE_URL = `${API_URL.replace(/^http/, "ws")}/v1/presence/live`;

// Reads one message from the line: {"online": true|false}, {"version": n}, or both. Anything
// else ("pong", junk, a version that isn't a whole number of 0 or more) is ignored.
function readMessage(data: unknown): { online: boolean | null; version: number | null } {
  const none = { online: null, version: null };
  if (typeof data !== "string") return none;
  try {
    const m = JSON.parse(data) as { online?: unknown; version?: unknown } | null;
    const online = typeof m?.online === "boolean" ? m.online : null;
    const v = m?.version;
    const version = typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null;
    return { online, version };
  } catch {
    return none;
  }
}

/**
 * Opens the live line and keeps it open: it passes on each status the backend sends, pings now
 * and then, and after a drop tries again on the slowing waits (or, with no internet at all, waits
 * for the network to come back). `onDown` hears each time the line is down and can't hear Dev,
 * so the status can be checked another way meanwhile. `onVersion` hears the content version the
 * backend sends when the line opens and after each save in Dev. Returns a stop function that
 * closes it and cancels everything.
 */
export function startLine(
  onStatus: (online: boolean) => void,
  deps: LineDeps,
  onDown: () => void = () => {},
  onVersion: (version: number) => void = () => {},
): () => void {
  let stopped = false;
  let socket: WebSocketLike | null = null;
  let tries = 0;
  let stopCurrent = () => {};
  let retry: ReturnType<typeof setTimeout> | undefined;
  let unwatch: (() => void) | null = null;

  const open = async () => {
    if (stopped) return;
    const kind = await deps.getNetwork().catch((): NetworkKind => "none");
    if (stopped) return;
    if (kind === "none") {
      // No internet: wait for some, rather than spending tries that can't work. The phone's
      // network news can go missing after a glitch, so look again every minute as well; that
      // only asks the phone, so it costs the backend nothing.
      onDown();
      if (!unwatch) {
        unwatch = deps.watchNetwork((k) => {
          if (k === "none" || !unwatch) return;
          const stopWatching = unwatch;
          unwatch = null;
          stopWatching();
          clearTimeout(retry);
          void open();
        });
      }
      clearTimeout(retry);
      retry = setTimeout(() => void open(), LIVE.backoffMs[LIVE.backoffMs.length - 1]);
      return;
    }
    // Online: stop waiting for news of it.
    clearTimeout(retry);
    unwatch?.();
    unwatch = null;
    const s = deps.connect(LIVE_URL);
    socket = s;
    // Each line keeps its own timers, so a line that opens late can't leave one running.
    let ping: ReturnType<typeof setInterval> | undefined;
    let stable: ReturnType<typeof setTimeout> | undefined;
    const current = () => !stopped && socket === s;
    s.onopen = () => {
      // On Android, closing a line that's still connecting does nothing; if it was let go
      // meanwhile, close it now that it can be closed.
      if (!current()) {
        s.close();
        return;
      }
      ping = setInterval(() => s.send("ping"), LIVE.pingMs);
      // Only a line that stays up a while starts the waits over; one that's cut straight away
      // (even after it said hello) keeps slowing down.
      stable = setTimeout(() => {
        tries = 0;
      }, LIVE.stableMs);
    };
    s.onmessage = (e) => {
      if (!current()) return;
      const { online, version } = readMessage(e.data);
      if (online !== null) onStatus(online);
      if (version !== null) onVersion(version);
    };
    s.onerror = () => {
      // A close always follows; the retry happens there.
    };
    s.onclose = () => {
      clearInterval(ping);
      clearTimeout(stable);
      if (socket !== s) return;
      socket = null;
      if (stopped) return;
      onDown();
      const wait = LIVE.backoffMs[Math.min(tries, LIVE.backoffMs.length - 1)];
      tries++;
      retry = setTimeout(() => void open(), wait);
    };
    stopCurrent = () => {
      clearInterval(ping);
      clearTimeout(stable);
    };
  };

  void open();
  return () => {
    stopped = true;
    clearTimeout(retry);
    stopCurrent();
    unwatch?.();
    unwatch = null;
    const s = socket;
    socket = null;
    s?.close();
  };
}

// The real phone bits, loaded lazily inside a try so tests and odd platforms never touch native code.
export const realLineDeps: LineDeps = {
  connect: (url) => new WebSocket(url) as unknown as WebSocketLike,
  getNetwork: async () => {
    try {
      return networkKind(await require("expo-network").getNetworkStateAsync());
    } catch {
      return "wifi";
    }
  },
  watchNetwork: (cb) => {
    try {
      const sub = require("expo-network").addNetworkStateListener((s: { type?: string; isConnected?: boolean }) =>
        cb(networkKind(s)),
      );
      return () => sub.remove();
    } catch {
      return () => {};
    }
  },
};
