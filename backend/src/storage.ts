import { STORAGE_LIMIT_BYTES, type BucketReading, type StorageReading } from "../../shared/stats";

// The two secrets the owner sets with `wrangler secret put`. Both are optional: without them
// storage just reads as unknown.
export type StorageSecrets = { CF_ANALYTICS_TOKEN?: string; CF_ACCOUNT_ID?: string };

const GRAPHQL_URL = "https://api.cloudflare.com/client/v4/graphql";

// Cloudflare samples bucket sizes every so often, so we look back two days to be sure each bucket
// has at least one reading, then keep only its newest one.
const LOOK_BACK_MS = 48 * 3600_000;

const QUERY = `query R2Storage($account: string!, $since: Time!) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      r2StorageAdaptiveGroups(limit: 1000, filter: { datetime_geq: $since }, orderBy: [datetime_DESC]) {
        max { payloadSize metadataSize objectCount }
        dimensions { bucketName datetime }
      }
    }
  }
}`;

type Group = {
  max: { payloadSize: number; metadataSize: number; objectCount: number };
  dimensions: { bucketName: string; datetime: string };
};

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function isGroup(g: unknown): g is Group {
  const x = g as Group | null;
  return (
    !!x &&
    !!x.max &&
    !!x.dimensions &&
    isNum(x.max.payloadSize) &&
    isNum(x.max.metadataSize) &&
    isNum(x.max.objectCount) &&
    typeof x.dimensions.bucketName === "string" &&
    typeof x.dimensions.datetime === "string"
  );
}

// How much each R2 bucket on the account holds, from Cloudflare's analytics. Any trouble at all
// (no secrets, offline, refused, an odd answer) gives null, so the stats screen shows a dash
// instead of a wrong number. It never throws.
export async function readStorage(
  env: StorageSecrets,
  doFetch: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<StorageReading | null> {
  const token = env.CF_ANALYTICS_TOKEN;
  const account = env.CF_ACCOUNT_ID;
  if (!token || !account) return null;

  try {
    const res = await doFetch(GRAPHQL_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: QUERY, variables: { account, since: new Date(now - LOOK_BACK_MS).toISOString() } }),
    });
    if (!res.ok) return null;

    const body = (await res.json()) as {
      data?: { viewer?: { accounts?: { r2StorageAdaptiveGroups?: unknown }[] } } | null;
      errors?: unknown[] | null;
    };
    if (Array.isArray(body.errors) && body.errors.length > 0) return null;

    const groups = body.data?.viewer?.accounts?.[0]?.r2StorageAdaptiveGroups;
    if (!Array.isArray(groups) || !groups.every(isGroup)) return null;

    // Groups come newest first, so the first one we meet for a bucket is its latest size.
    const newest = new Map<string, BucketReading>();
    let measuredAt: string | null = null;
    for (const g of groups) {
      const name = g.dimensions.bucketName;
      if (measuredAt === null || g.dimensions.datetime > measuredAt) measuredAt = g.dimensions.datetime;
      if (!newest.has(name)) {
        newest.set(name, { name, bytes: g.max.payloadSize + g.max.metadataSize, objects: g.max.objectCount });
      }
    }

    const buckets = [...newest.values()].sort((a, b) => b.bytes - a.bytes);
    return { limitBytes: STORAGE_LIMIT_BYTES, measuredAt, buckets };
  } catch {
    return null;
  }
}
