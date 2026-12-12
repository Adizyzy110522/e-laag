// New place ids look like "bato-kuyas-grill-k3f9": the area, a readable slug of the name,
// and 4 random characters so two places with the same name don't clash.
// (The 24 sample places keep their old ids, like "matalom-1".)
export function newPlaceId(areaId: string, name: string, rand: () => number = Math.random): string {
  const slug =
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "") // é → e, ñ → n
      .toLowerCase()
      .replace(/['’]/g, "") // "Kuya's" → "kuyas", not "kuya-s"
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/g, "") || "place";
  const suffix = Math.floor(rand() * 36 ** 4)
    .toString(36)
    .padStart(4, "0");
  return `${areaId}-${slug}-${suffix}`;
}

// Event ids are made the same way ("bato-town-fiesta-x7q2"), from the town and the title.
export const newEventId = newPlaceId;
