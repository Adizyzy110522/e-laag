import { allowed, iconFor, needsMobilePrompt, networkKind, planCheck } from "../updatesLogic";

// The everyday starting point for iconFor: online, nothing running, no update known.
const base = {
  online: true,
  auto: true,
  allowed: true,
  updateWaiting: false,
  serverVersion: 3,
  dismissedVersion: null,
  job: null,
  justFinished: false,
} as const;

describe("the spec's table", () => {
  it.each([
    // auto, allowed, waiting → what a check does, what the icon shows (nothing running yet)
    [true, true, true, "download", "hidden"],
    [true, false, true, "wait", "available"],
    [true, false, false, "wait", "hidden"],
    [false, true, true, "wait", "available"],
    [false, false, true, "wait", "available"],
    [true, true, false, "photos", "hidden"],
    [false, true, false, "wait", "hidden"],
  ] as const)("auto %s, allowed %s, update waiting %s → %s, icon %s", (auto, ok, waiting, plan, icon) => {
    expect(planCheck({ auto, allowed: ok, updateWaiting: waiting })).toBe(plan);
    expect(iconFor({ ...base, auto, allowed: ok, updateWaiting: waiting })).toBe(icon);
  });

  it("an update downloading shows the downloading icon", () => {
    expect(iconFor({ ...base, updateWaiting: true, job: "update" })).toBe("downloading");
  });
});

describe("iconFor", () => {
  it("a photos-only run stays hidden", () => {
    expect(iconFor({ ...base, job: "photos" })).toBe("hidden");
  });
  it("just after an update finishes it shows done", () => {
    expect(iconFor({ ...base, justFinished: true })).toBe("done");
  });
  it("offline hides it even with an update waiting", () => {
    expect(iconFor({ ...base, online: false, auto: false, updateWaiting: true })).toBe("hidden");
  });
  it("after Not now the same version is calm", () => {
    expect(iconFor({ ...base, auto: false, updateWaiting: true, dismissedVersion: 3 })).toBe("availableCalm");
  });
  it("a newer version than the dismissed one glows again", () => {
    expect(iconFor({ ...base, auto: false, updateWaiting: true, serverVersion: 4, dismissedVersion: 3 })).toBe("available");
  });
});

describe("networks", () => {
  it("reads the network type", () => {
    expect(networkKind({ type: "CELLULAR", isConnected: true })).toBe("mobile");
    expect(networkKind({ type: "WIFI", isConnected: true })).toBe("wifi");
    expect(networkKind({ type: "UNKNOWN", isConnected: true })).toBe("wifi");
    expect(networkKind({ type: "ETHERNET", isConnected: true })).toBe("wifi");
    expect(networkKind({ type: "WIFI", isConnected: false })).toBe("none");
    expect(networkKind({ type: "NONE", isConnected: true })).toBe("none");
  });
  it("follows the user's rule", () => {
    expect(allowed("wifi", "wifi")).toBe(true);
    expect(allowed("wifi", "mobile")).toBe(false);
    expect(allowed("mobile", "wifi")).toBe(false);
    expect(allowed("mobile", "mobile")).toBe(true);
    expect(allowed("both", "mobile")).toBe(true);
    expect(allowed("both", "none")).toBe(false);
  });
  it("asks only before using mobile data", () => {
    expect(needsMobilePrompt("wifi", "mobile")).toBe(true);
    expect(needsMobilePrompt("mobile", "wifi")).toBe(false);
    expect(needsMobilePrompt("both", "mobile")).toBe(false);
    expect(needsMobilePrompt("wifi", "wifi")).toBe(false);
  });
});
