// Towns: the municipalities E-Laag covers. The owner adds, hides, orders and removes them from
// E-laag: Dev, and sets each one's logo (its badge on Home) and cover (its Show Areas card).
// Every app and the backend share these rules.
import { CATALOGUE } from "./town-catalogue";

export type Town = {
  id: string;
  name: string;
  /** Hidden towns stay out of E-Laag, with their places and events, until the owner shows them. */
  shown: boolean;
  /** An uploaded PNG; no logo means the town's initial is shown instead. */
  logo?: string;
  /** An uploaded photo for the town's card under Show Areas. */
  cover?: string;
};

export type CatalogueTown = { id: string; name: string; province: "Leyte" | "Southern Leyte" };

/** Every town the owner can add: Leyte and Southern Leyte, named as the bundled map names them. */
export const TOWN_CATALOGUE: CatalogueTown[] = CATALOGUE.map((t) => ({ ...t }));

/** The three towns E-Laag started with, in their first order. Used when nothing else is known. */
export const ORIGINAL_TOWNS: Town[] = [
  { id: "matalom", name: "Matalom", shown: true },
  { id: "bato", name: "Bato", shown: true },
  { id: "hilongos", name: "Hilongos", shown: true },
];

// A town's id from its name: lowercase, accents dropped, anything else becomes "-".
// The catalogue script uses the same rule.
export function townSlug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export type TownsCheck = { ok: true; towns: Town[] } | { ok: false; errors: { towns: string } };

const fail = (message: string): TownsCheck => ({ ok: false, errors: { towns: message } });
const PHOTO_PENDING = "A photo hasn't uploaded yet. Please try saving again.";

// The whole list is saved at once, in its new order. Each town must be a catalogue town with
// the catalogue's name, listed once; photos must already be uploaded.
export function validateTowns(v: unknown, catalogue: CatalogueTown[] = TOWN_CATALOGUE): TownsCheck {
  if (!Array.isArray(v)) return fail("Towns must be a list.");
  if (v.length === 0) return fail("Keep at least one town.");
  const names = new Map(catalogue.map((t) => [t.id, t.name]));
  const seen = new Set<string>();
  const towns: Town[] = [];
  for (const raw of v) {
    if (typeof raw !== "object" || raw === null) return fail("Each town must be an object.");
    const { id, name, shown, logo, cover } = raw as Record<string, unknown>;
    if (typeof id !== "string" || !names.has(id)) return fail("Unknown town.");
    if (name !== names.get(id)) return fail(`${String(name)} isn't spelled the way the map spells it.`);
    if (seen.has(id)) return fail(`${name} is listed twice.`);
    seen.add(id);
    if (typeof shown !== "boolean") return fail("Shown must be true or false.");
    const town: Town = { id, name: names.get(id) as string, shown };
    for (const [key, value] of [["logo", logo], ["cover", cover]] as const) {
      if (value === undefined || value === null || value === "") continue;
      if (typeof value !== "string" || !value.startsWith("https://")) return fail(PHOTO_PENDING);
      town[key] = value as string;
    }
    towns.push(town);
  }
  return { ok: true, towns };
}

/** The badge shape older E-Laag apps read from their content. */
export type LegacyBadge = { areaId: string; shown: boolean; logo?: string };

// What older E-Laag apps get as `badges`: only the three towns they know, in list order.
export function legacyBadges(towns: Town[]): LegacyBadge[] {
  const known = new Set(ORIGINAL_TOWNS.map((t) => t.id));
  return towns
    .filter((t) => known.has(t.id))
    .map((t) => (t.logo ? { areaId: t.id, shown: t.shown, logo: t.logo } : { areaId: t.id, shown: t.shown }));
}
