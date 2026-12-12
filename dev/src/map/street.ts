// The street under a pin, from the road names drawn on the offline map.

type RoadFeature = { properties?: { name?: unknown; kind?: unknown } | null };
const MAJOR = new Set(["highway", "major_road", "medium_road"]);

// A named major road wins over a named small one; unnamed roads are skipped.
export function streetFrom(features: RoadFeature[]): string | null {
  const named = features
    .map((f) => ({ name: typeof f.properties?.name === "string" ? f.properties.name.trim() : "", major: MAJOR.has(String(f.properties?.kind)) }))
    .filter((r) => r.name);
  return (named.find((r) => r.major) ?? named[0])?.name ?? null;
}

// "Rizal Street, Bato", or just the town, or nothing.
export const addressFor = (street: string | null, town: string | null) => [street, town].filter(Boolean).join(", ");
