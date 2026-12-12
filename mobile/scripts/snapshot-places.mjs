// Saves the backend's current places, events and badges into src/data/bundled-places.json,
// src/data/bundled-events.json and src/data/bundled-badges.json, so a fresh install with no
// signal still has real content to show. All come from one request, so they always belong to the same version.
// Run before a release: `npm run snapshot`.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const API_URL = "https://e-laag-api.zyrell-baculi3.workers.dev";
const placesOut = fileURLToPath(new URL("../src/data/bundled-places.json", import.meta.url));
const eventsOut = fileURLToPath(new URL("../src/data/bundled-events.json", import.meta.url));
const badgesOut = fileURLToPath(new URL("../src/data/bundled-badges.json", import.meta.url));

const res = await fetch(`${API_URL}/v1/content`);
if (!res.ok) throw new Error(`Backend answered ${res.status}`);
const body = await res.json();
const hasIds = (list) => Array.isArray(list) && list.every((x) => typeof x?.id === "string");
const badges = Array.isArray(body.badges) ? body.badges : [];
if (typeof body.version !== "number" || !hasIds(body.places) || !hasIds(body.events)) {
  throw new Error("That doesn't look like E-Laag's content; nothing was saved.");
}
writeFileSync(placesOut, JSON.stringify({ version: body.version, places: body.places }, null, 2) + "\n");
writeFileSync(eventsOut, JSON.stringify({ version: body.version, events: body.events }, null, 2) + "\n");
writeFileSync(badgesOut, JSON.stringify({ version: body.version, badges }, null, 2) + "\n");
console.log(`Saved ${body.places.length} places, ${body.events.length} events and ${badges.length} badges (version ${body.version}).`);
