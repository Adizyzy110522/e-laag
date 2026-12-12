/// <reference types="node" />
// Copies E-Laag's 24 sample places into src/seed/places.json, the starting data for the Dev
// app's local mode. A build-time copy: the app itself never imports E-Laag's code.
// Run with: npm run seed  (add --force to overwrite)
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Place } from "../../shared/places";
import { places as samples } from "../../mobile/src/data/mock";

const places: Place[] = samples; // fails to type-check if the two shapes drift apart
const out = join(import.meta.dirname, "..", "src", "seed", "places.json");
if (existsSync(out) && !process.argv.includes("--force")) {
  console.error("src/seed/places.json already exists. Use --force to overwrite it.");
  process.exit(1);
}
writeFileSync(out, JSON.stringify(places, null, 2) + "\n");
console.log(`Wrote ${places.length} places to src/seed/places.json`);
