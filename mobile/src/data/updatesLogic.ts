// The rules behind Automatic Downloads, kept as small plain functions so every case in the
// design's table can be tested directly. Nothing here touches the network or the screen.

/** Which networks the user lets E-Laag download over. */
export type NetworkRule = "wifi" | "mobile" | "both";
/** What the phone is on right now. Anything connected that isn't mobile data counts as Wi-Fi. */
export type NetworkKind = "wifi" | "mobile" | "none";
export type DownloadSettings = { auto: boolean; network: NetworkRule };

/** Automatic Downloads on, Wi-Fi only: updates arrive without spending mobile data. */
export const DEFAULT_DOWNLOADS: DownloadSettings = { auto: true, network: "wifi" };

/** Turns expo-network's state into the three kinds the rules care about. */
export function networkKind(s: { type?: string; isConnected?: boolean }): NetworkKind {
  if (!s.isConnected || s.type === "NONE") return "none";
  return s.type === "CELLULAR" ? "mobile" : "wifi";
}

/** Whether the user's rule lets E-Laag download on this network. */
export function allowed(rule: NetworkRule, kind: NetworkKind): boolean {
  if (kind === "none") return false;
  return rule === "both" || rule === kind;
}

/** Ask "Use mobile data?" only when we'd spend mobile data the rule doesn't allow. Wi-Fi is free. */
export const needsMobilePrompt = (rule: NetworkRule, kind: NetworkKind): boolean =>
  kind === "mobile" && !allowed(rule, kind);

/**
 * What a check should do: download the update, quietly fill in missing photos, or wait for the
 * user. Only Automatic Downloads on an allowed network ever downloads by itself.
 */
export function planCheck(o: { auto: boolean; allowed: boolean; updateWaiting: boolean }): "download" | "photos" | "wait" {
  if (!o.auto || !o.allowed) return "wait";
  return o.updateWaiting ? "download" : "photos";
}

export type IconState = "hidden" | "available" | "availableCalm" | "downloading" | "done";

/** What Home's update icon shows. It never shows for quiet photo top-ups. */
export function iconFor(o: {
  online: boolean;
  auto: boolean;
  allowed: boolean;
  updateWaiting: boolean;
  serverVersion: number | null;
  dismissedVersion: number | null;
  job: "update" | "photos" | null;
  justFinished: boolean;
}): IconState {
  if (o.job === "update") return "downloading";
  if (o.justFinished) return "done";
  if (!o.online || !o.updateWaiting) return "hidden";
  // About to download by itself: no point flashing red first.
  if (o.auto && o.allowed) return "hidden";
  // After "Not now" the icon stays, calm, until something newer arrives.
  if (o.dismissedVersion !== null && o.serverVersion !== null && o.dismissedVersion >= o.serverVersion) {
    return "availableCalm";
  }
  return "available";
}
