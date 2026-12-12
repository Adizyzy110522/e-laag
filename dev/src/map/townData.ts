import type { Town } from "./towns";

// Town and city borders for Region 8 (geoBoundaries: NAMRIA / PSA / OCHA Philippines,
// CC BY 3.0 IGO), copied from E-Laag's assets at install time. Loaded on first use.
let towns: Town[] | null = null;
export const loadTowns = (): Town[] => (towns ??= require("../../assets/map/region8-towns.json") as Town[]);
