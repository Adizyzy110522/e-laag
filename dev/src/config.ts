// The backend's public address. Not a secret: anyone can read places from it, and every
// change still needs the owner's sign-in.
export const API_URL = "https://e-laag-api.zyrell-baculi3.workers.dev";

// "local": places and inquiries live on this phone only (no sign-in). Kept for trying things out.
// "live": use the Cloudflare backend above, with the owner's sign-in.
// Switching doesn't carry anything over: places and photos made in local mode stay on the phone.
export type DataMode = "local" | "live";
export const DATA_MODE: DataMode = "live";
