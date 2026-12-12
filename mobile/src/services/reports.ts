import { API_URL } from "./api";

export type ReportType = "new_place" | "place_update" | "app_bug";
// placeId: set when the report was opened from a place's page, so it's clear which place it's about
export type Report = { type: ReportType; name: string; message: string; placeId?: string };

// Why a report didn't send: the backend's send limit ("too_many") or anything else ("failed").
export class ReportError extends Error {
  constructor(public kind: "too_many" | "failed") {
    super(kind);
    this.name = "ReportError";
  }
}

// Sends a report to the backend, where it shows up in E-laag: Dev's Inquiries.
// Later: if the phone is offline, queue the report in local SQLite and send it when the connection returns.
// Gives up after `timeoutMs`, so a stalled connection on weak signal ends in "Couldn't send"
// instead of "Sending…" forever.
export async function sendReport(report: Report, doFetch: typeof fetch = fetch, timeoutMs = 15_000): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await doFetch(`${API_URL}/v1/inquiries`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "main",
        kind: report.type,
        name: report.name,
        message: report.message,
        ...(report.placeId ? { placeId: report.placeId } : {}),
      }),
    });
  } catch {
    throw new ReportError("failed");
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 429) throw new ReportError("too_many");
  if (!res.ok) throw new ReportError("failed");
}
