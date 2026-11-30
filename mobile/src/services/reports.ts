import { Platform } from "react-native";

export type ReportType = "new_place" | "place_update" | "app_bug";
// placeId: set when the report was opened from a place's page, so it's clear which place it's about
export type Report = { type: ReportType; name: string; message: string; placeId?: string };

// TODO: replace the body with a POST to the Worker API (e.g. https://api.yourdomain.com/reports),
// which saves the report in D1 so it shows up in the admin panel. Until then this only simulates sending.
// Later: if the phone is offline, queue the report in local SQLite and send it when the connection returns.
export async function sendReport(report: Report): Promise<void> {
  const payload = {
    ...report,
    platform: Platform.OS,
    sentAt: new Date().toISOString(),
  };
  await new Promise((resolve) => setTimeout(resolve, 900));
  console.log("Report (not sent anywhere yet):", payload);
}
