// The numbers behind Dev's stats corner and Stats screen: who's using E-Laag, and how much of
// Cloudflare's free storage is used. The backend builds them; Dev shows them.

/** One R2 bucket's latest storage reading from Cloudflare. */
export type BucketReading = { name: string; bytes: number; objects: number };

/** Every R2 bucket in the account, against the free ceiling. */
export type StorageReading = {
  limitBytes: number;
  /** When Cloudflare took its newest reading, or null when there's none yet. */
  measuredAt: string | null;
  buckets: BucketReading[];
};

/** The answer of GET /v1/stats. `storage` is null when Cloudflare's numbers can't be read. */
export type Stats = {
  live: number;
  installs: number;
  downloads: number;
  storage: StorageReading | null;
  database: { bytes: number; limitBytes: number };
};

/** Cloudflare's free R2 storage, shared by every bucket in the account. */
export const STORAGE_LIMIT_BYTES = 10_000_000_000;
/** The most one D1 database can hold on the free plan. */
export const DATABASE_LIMIT_BYTES = 500_000_000;

/** An install counts as live if it checked in this recently. */
export const LIVE_MS = 10 * 60_000;
/** A busy install's "last seen" moves forward at most this often, to save database writes. */
export const INSTALL_WRITE_GAP_MS = 4 * 60_000;

const INSTALL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** E-Laag's anonymous install IDs are lowercase random UUIDs (version 4). */
export function isInstallId(v: unknown): v is string {
  return typeof v === "string" && INSTALL_ID.test(v);
}

const LABELS: Record<string, string> = {
  "e-laag-photos": "E-Laag photos",
  cazmirecreates: "Cazmire Creates",
};

/** A friendly name for a bucket; buckets we don't know keep their own name. */
export const bucketLabel = (name: string): string => LABELS[name] ?? name;

/** Sizes the way Cloudflare counts them (1 GB = 1,000,000,000 bytes). */
export function formatBytes(bytes: number): string {
  if (bytes < 1e6) return `${Math.round(bytes / 1e3)} KB`;
  if (bytes < 1e9) return `${Math.round(bytes / 1e6)} MB`;
  return `${(bytes / 1e9).toFixed(1)} GB`;
}

/** Everything stored across the account's buckets. */
export const storageUsed = (s: StorageReading): number => s.buckets.reduce((sum, b) => sum + b.bytes, 0);
