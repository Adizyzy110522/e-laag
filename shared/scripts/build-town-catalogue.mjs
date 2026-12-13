// Builds shared/town-catalogue.ts: every town in Leyte and Southern Leyte that the owner can
// add to E-Laag from Dev. The names come from the map's own town data, so a town is always
// spelled the way the map spells it. Run again only if the map data or the provinces change:
//   node shared/scripts/build-town-catalogue.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PROVINCES = ["Leyte", "Southern Leyte"];
const mapFile = fileURLToPath(new URL("../../mobile/assets/map/region8-towns.json", import.meta.url));
const out = fileURLToPath(new URL("../town-catalogue.ts", import.meta.url));

// Same rule as townSlug in shared/towns.ts: lowercase, accents dropped, anything else becomes "-".
const slug = (name) =>
  name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const towns = JSON.parse(readFileSync(mapFile, "utf8"))
  .filter((t) => PROVINCES.includes(t.p))
  .map((t) => ({ id: slug(t.n), name: t.n, province: t.p }))
  .sort((a, b) => a.name.localeCompare(b.name));

const ids = new Set(towns.map((t) => t.id));
if (ids.size !== towns.length) throw new Error("Two towns share an id; add a province suffix.");

const body = towns.map((t) => `  { id: ${JSON.stringify(t.id)}, name: ${JSON.stringify(t.name)}, province: ${JSON.stringify(t.province)} },`).join("\n");
writeFileSync(
  out,
  `// Made by shared/scripts/build-town-catalogue.mjs from the bundled map. Don't edit by hand.\n` +
    `export const CATALOGUE = [\n${body}\n] as const;\n`,
);
console.log(`${towns.length} towns`);
