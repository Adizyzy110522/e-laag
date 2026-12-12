import { API_URL } from "../api";
import { ReportError, sendReport } from "../reports";

// A fake fetch that answers with one status and remembers what it was sent.
function fakeFetch(status: number) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response("{}", { status, headers: { "Content-Type": "application/json" } });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

const report = { type: "place_update" as const, name: "Ana", message: "Fee is now ₱60", placeId: "bato-1" };

const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ReportError);
    return e as ReportError;
  }
  throw new Error("expected the send to fail");
};

describe("sendReport", () => {
  it("posts the report to the backend as an inquiry from E-Laag", async () => {
    const { fn, calls } = fakeFetch(201);
    await expect(sendReport(report, fn)).resolves.toBeUndefined();
    expect(calls[0].url).toBe(`${API_URL}/v1/inquiries`);
    expect(calls[0].init.method).toBe("POST");
    expect((calls[0].init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      source: "main",
      kind: "place_update",
      name: "Ana",
      message: "Fee is now ₱60",
      placeId: "bato-1",
    });
  });

  it("leaves placeId out when the report isn't about one place", async () => {
    const { fn, calls } = fakeFetch(201);
    await sendReport({ type: "app_bug", name: "", message: "Map is blank" }, fn);
    expect(JSON.parse(calls[0].init.body as string)).not.toHaveProperty("placeId");
  });

  it("says 'too_many' when the backend's send limit is reached", async () => {
    expect((await failure(sendReport(report, fakeFetch(429).fn))).kind).toBe("too_many");
  });

  it("says 'failed' for any other answer or no connection", async () => {
    expect((await failure(sendReport(report, fakeFetch(500).fn))).kind).toBe("failed");
    expect((await failure(sendReport(report, fakeFetch(400).fn))).kind).toBe("failed");
    const offline = jest.fn(async () => {
      throw new TypeError("Network request failed");
    }) as unknown as typeof fetch;
    expect((await failure(sendReport(report, offline))).kind).toBe("failed");
  });

  it("gives up after 15 seconds on a connection that never answers", async () => {
    jest.useFakeTimers();
    try {
      const stalled = jest.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted")))),
      ) as unknown as typeof fetch;
      const sent = sendReport(report, stalled).catch((e) => e);
      await jest.advanceTimersByTimeAsync(14_000);
      expect(jest.isMockFunction(stalled) && (stalled as unknown as jest.Mock).mock.calls).toHaveLength(1);
      await jest.advanceTimersByTimeAsync(1_500);
      const err = await sent;
      expect(err).toBeInstanceOf(ReportError);
      expect((err as ReportError).kind).toBe("failed");
    } finally {
      jest.useRealTimers();
    }
  });
});
