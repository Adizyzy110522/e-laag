// Saves the backend's current places into src/data/bundled-places.json, so a fresh install
// with no signal still has real places to show. Run before a release: `npm run snapshot`.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const API_URL = "https://e-laag-api.zyrell-baculi3.workers.dev";
const out = fileURLToPath(new URL("../src/data/bundled-places.json", import.meta.url));

const res = await fetch(`${API_URL}/v1/places`);
if (!res.ok) throw new Error(`Backend answered ${res.status}`);
const body = await res.json();
if (typeof body.version !== "number" || !Array.isArray(body.places) || body.places.some((p) => typeof p.id !== "string")) {
  throw new Error("That doesn't look like a place list; nothing was saved.");
}
writeFileSync(out, JSON.stringify({ version: body.version, places: body.places }, null, 2) + "\n");
console.log(`Saved ${body.places.length} places (version ${body.version}) to src/data/bundled-places.json`);
