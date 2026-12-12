// Copies E-Laag's offline map files into dev/assets/map so the Dev app can show the same map
// without importing anything from the E-Laag app. Runs after `npm install`; the copies are
// git-ignored (the originals live in mobile/assets/map).
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const from = join(here, "..", "..", "mobile", "assets", "map");
const to = join(here, "..", "assets", "map");
const files = ["region8.pmtiles", "region8-towns.json", "glyphs/NotoSansMedium-0-255.pbf", "glyphs/OFL.txt"];

if (!existsSync(from)) {
  console.warn("copy-map: mobile/assets/map not found, skipping (the map won't show until it's copied).");
  process.exit(0);
}
for (const f of files) {
  mkdirSync(dirname(join(to, f)), { recursive: true });
  copyFileSync(join(from, f), join(to, f));
}
console.log(`copy-map: copied ${files.length} map files into assets/map`);
