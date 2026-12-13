import { STORAGE_LIMIT_BYTES, storageUsed, type StorageReading } from "../../shared/stats";

const GB = 1_000_000_000;
const DASH = "—";
const limitGb = (s: StorageReading | null) => `${+((s?.limitBytes ?? STORAGE_LIMIT_BYTES) / GB).toFixed(1)} GB`;

// "1.2 / 10 GB": storage used against the free ceiling, or a dash when there's no reading.
export function storageFraction(s: StorageReading | null): string {
  return s ? `${(storageUsed(s) / GB).toFixed(1)} / ${limitGb(s)}` : `${DASH} / ${limitGb(s)}`;
}

// "1.2 GB" used, or a dash when there's no reading.
export const storageUsedGb = (s: StorageReading | null): string => (s ? `${(storageUsed(s) / GB).toFixed(1)} GB` : DASH);

// "of 10 GB": the free ceiling.
export const storageLimitNote = (s: StorageReading | null): string => `of ${limitGb(s)}`;

// Storage is worth a warning from 80% of the free ceiling on.
export const storageIsNearlyFull = (s: StorageReading | null): boolean => !!s && storageUsed(s) >= 0.8 * s.limitBytes;
