import { describe, expect, it } from "vitest";
import { bucketLabel, formatBytes, isInstallId, storageUsed, DATABASE_LIMIT_BYTES, STORAGE_LIMIT_BYTES } from "../stats";

const GOOD = "3f2b8c1e-9a4d-4e7f-8b2a-1c3d5e7f9a0b";

describe("isInstallId", () => {
  it("accepts a lowercase UUID v4", () => {
    expect(isInstallId(GOOD)).toBe(true);
  });

  it("rejects anything else", () => {
    for (const bad of ["", "abc", GOOD.toUpperCase(), "3f2b8c1e-9a4d-1e7f-8b2a-1c3d5e7f9a0b", `${GOOD}x`, 42, null, undefined]) {
      expect(isInstallId(bad)).toBe(false);
    }
  });
});

describe("bucketLabel", () => {
  it("names the two known buckets and leaves others as they are", () => {
    expect(bucketLabel("e-laag-photos")).toBe("E-Laag photos");
    expect(bucketLabel("cazmirecreates")).toBe("Cazmire Creates");
    expect(bucketLabel("other-bucket")).toBe("other-bucket");
  });
});

describe("formatBytes", () => {
  it("uses whole KB and MB, and GB to one decimal", () => {
    expect(formatBytes(0)).toBe("0 KB");
    expect(formatBytes(110592)).toBe("111 KB");
    expect(formatBytes(900_000_000)).toBe("900 MB");
    expect(formatBytes(1_200_000_000)).toBe("1.2 GB");
    expect(formatBytes(10_000_000_000)).toBe("10.0 GB");
  });
});

describe("storageUsed", () => {
  it("adds up every bucket", () => {
    expect(
      storageUsed({
        limitBytes: 1,
        measuredAt: null,
        buckets: [
          { name: "a", bytes: 2, objects: 1 },
          { name: "b", bytes: 3, objects: 1 },
        ],
      }),
    ).toBe(5);
  });
});

describe("limits", () => {
  it("are Cloudflare's free 10 GB of R2 and 500 MB per D1 database", () => {
    expect(STORAGE_LIMIT_BYTES).toBe(10_000_000_000);
    expect(DATABASE_LIMIT_BYTES).toBe(500_000_000);
  });
});
