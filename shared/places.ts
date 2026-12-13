// What a place looks like, and the rules every place must follow.
// E-Laag, the Dev app and the backend all read this one file, so they can never
// disagree about what a valid place is. Keep it free of React Native imports.

// The kinds of place, in the same order E-Laag's sample data uses.
export const PLACE_TYPES = [
  "Restobar",
  "Resort",
  "Nature Spot",
  "Restaurant",
  "Food Hub",
  "Public Spot",
  "Religious Site",
] as const;
export type PlaceType = (typeof PLACE_TYPES)[number];

// The towns E-Laag covers today.
// A town's id. Towns are data now (see towns.ts), so any id the stored list knows is valid.
export type AreaId = string;

// Amenity icons E-Laag knows how to draw, in its catalogue order.
export const AMENITY_KEYS = [
  "wifi",
  "restrooms",
  "parking",
  "pool",
  "cottages",
  "shower",
  "aircon",
  "videoke",
  "pets",
  "charging",
  "restaurant",
  "bar",
  "kitchen",
  "beach",
  "wheelchair",
  "firstaid",
  "lifeguard",
  "camping",
  "hall",
  "cards",
  "generator",
  "water",
  "lockers",
  "rooms",
] as const;
export type AmenityKey = (typeof AMENITY_KEYS)[number];

// A generous box around Eastern Visayas (Region 8): [minLng, minLat, maxLng, maxLat].
// A pin outside it is almost certainly a typo or a wrong tap on the map.
export const REGION_BOUNDS = [124.0, 9.9, 126.1, 12.65] as const;

export type Place = {
  id: string;
  areaId: string;
  name: string;
  category: PlaceType;
  images: string[];
  location: { lat: number; lng: number; address: string; landmark: string };
  hours: { label: string; time: string }[]; // e.g. Daytime / Nighttime
  openDays: number[]; // 0 = Sunday … 6 = Saturday
  availabilityNote?: string;
  amenities: AmenityKey[];
  facilities: string[];
  fees: { label: string; amount: string }[];
  policies: string[];
  contact: { phones: string[]; facebook?: string };
  verified: string;
};

// A place before the backend has given it an id.
export type PlaceInput = Omit<Place, "id">;

export type PlaceCheck =
  | { ok: true; place: PlaceInput }
  | { ok: false; errors: Record<string, string> };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

// Checks anything that claims to be a place (usually a request body) and hands back a
// tidy copy: strings trimmed, missing lists turned into []. On failure, `errors` is keyed
// by field path ("name", "location.address") so a form can show each message by its field.
// `townIds`, when given, is the list of towns the place may be in (the backend passes its stored
// list). Without it, any town id passes: E-Laag tidies downloaded places that way, so a place in
// a newly added town isn't thrown away.
export function validatePlace(input: unknown, townIds?: readonly string[]): PlaceCheck {
  if (!isObj(input)) return { ok: false, errors: { place: "Expected a place object." } };
  const errors: Record<string, string> = {};

  // Optional text: missing is fine (becomes ""), anything but a string is not.
  const text = (v: unknown, key: string): string => {
    if (v === undefined || v === null) return "";
    if (typeof v !== "string") {
      errors[key] = "Must be text.";
      return "";
    }
    return v.trim();
  };
  // Required text: same as above, but blank is an error too.
  const needText = (v: unknown, key: string, label: string): string => {
    const s = text(v, key);
    if (!s && !errors[key]) errors[key] = `${label} is required.`;
    return s;
  };
  // A list whose items each pass `item`; missing means an empty list.
  // `item` returns undefined for the wrong shape (an error) and null for a blank row,
  // which is quietly dropped, like an empty row left at the bottom of a form.
  // Repeats are dropped too, so "wifi" never shows twice.
  const list = <T>(v: unknown, key: string, item: (x: unknown) => T | null | undefined): T[] => {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) {
      errors[key] = "Must be a list.";
      return [];
    }
    const out: T[] = [];
    const seen = new Set<string>();
    for (const x of v) {
      const ok = item(x);
      if (ok === undefined) {
        errors[key] = "Has an item in the wrong shape.";
        return [];
      }
      if (ok === null) continue;
      const k = JSON.stringify(ok);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(ok);
    }
    return out;
  };
  const str = (x: unknown) => (typeof x !== "string" ? undefined : x.trim() || null);
  const pair = <A extends string, B extends string>(a: A, b: B) => (x: unknown) => {
    if (!isObj(x) || typeof x[a] !== "string" || typeof x[b] !== "string") return undefined;
    const row = { [a]: (x[a] as string).trim(), [b]: (x[b] as string).trim() } as Record<A | B, string>;
    return row[a] || row[b] ? row : null;
  };

  const name = needText(input.name, "name", "Name");

  const category = input.category;
  if (category === undefined || category === null || category === "") errors.category = "Type is required.";
  else if (!PLACE_TYPES.includes(category as PlaceType)) errors.category = "Unknown type.";

  const areaId = input.areaId;
  if (areaId === undefined || areaId === null || areaId === "") errors.areaId = "Area is required.";
  else if (typeof areaId !== "string" || (townIds && !townIds.includes(areaId))) errors.areaId = "Unknown town.";

  // The pin and address. A missing location object is treated as all of it missing.
  const loc = isObj(input.location) ? input.location : {};
  const lat = loc.lat;
  const lng = loc.lng;
  if (!isNum(lat)) errors["location.lat"] = "Drop a pin on the map.";
  if (!isNum(lng)) errors["location.lng"] = "Drop a pin on the map.";
  if (isNum(lat) && isNum(lng)) {
    const [minLng, minLat, maxLng, maxLat] = REGION_BOUNDS;
    // The pin is one thing on the map, so put the message on both of its fields.
    if (lng < minLng || lng > maxLng || lat < minLat || lat > maxLat)
      errors["location.lat"] = errors["location.lng"] = "The pin must be in Eastern Visayas.";
  }
  const address = needText(loc.address, "location.address", "Address");
  const landmark = text(loc.landmark, "location.landmark");

  const images = list(input.images, "images", str);
  const hours = list(input.hours, "hours", pair("label", "time"));
  const openDays = list(input.openDays, "openDays", (x) =>
    Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 6 ? (x as number) : undefined,
  );
  const amenities = list(input.amenities, "amenities", (x) =>
    AMENITY_KEYS.includes(x as AmenityKey) ? (x as AmenityKey) : undefined,
  );
  const facilities = list(input.facilities, "facilities", str);
  const fees = list(input.fees, "fees", pair("label", "amount"));
  const policies = list(input.policies, "policies", str);

  // Contact: phones are a list; Facebook is optional text.
  let contactIn: Obj = {};
  if (isObj(input.contact)) contactIn = input.contact;
  else if (input.contact !== undefined && input.contact !== null) errors.contact = "Must be an object.";
  const phones = list(contactIn.phones, "contact.phones", str);
  const facebook = text(contactIn.facebook, "contact.facebook");

  const availabilityNote = text(input.availabilityNote, "availabilityNote");
  const verified = text(input.verified, "verified");

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const place: PlaceInput = {
    areaId: areaId as string,
    name,
    category: category as PlaceType,
    images,
    location: { lat: lat as number, lng: lng as number, address, landmark },
    hours,
    openDays,
    amenities,
    facilities,
    fees,
    policies,
    contact: facebook ? { phones, facebook } : { phones },
    verified,
  };
  // Leave empty optional notes out entirely, like the sample data does.
  if (availabilityNote) place.availabilityNote = availabilityNote;
  return { ok: true, place };
}

// What each amenity is called on screen (same words as E-Laag's catalogue).
export const AMENITY_LABELS: Record<AmenityKey, string> = {
  wifi: "Wi-Fi",
  restrooms: "Restrooms",
  parking: "Parking",
  pool: "Swimming pool",
  cottages: "Cottages",
  shower: "Showers",
  aircon: "Air-conditioned",
  videoke: "Videoke",
  pets: "Pet friendly",
  charging: "Charging",
  restaurant: "Restaurant",
  bar: "Bar",
  kitchen: "Kitchen",
  beach: "Beach access",
  wheelchair: "Wheelchair friendly",
  firstaid: "First aid",
  lifeguard: "Lifeguard",
  camping: "Camping",
  hall: "Function hall",
  cards: "Card / GCash",
  generator: "Generator",
  water: "Drinking water",
  lockers: "Lockers",
  rooms: "Rooms",
};

// The icon for each amenity, by its MaterialCommunityIcons name (the icon set E-Laag already
// draws with). The first ten match E-Laag's own catalogue exactly.
export const AMENITY_ICONS: Record<AmenityKey, string> = {
  wifi: "wifi",
  restrooms: "toilet",
  parking: "parking",
  pool: "pool",
  cottages: "tent",
  shower: "shower",
  aircon: "air-conditioner",
  videoke: "microphone-variant",
  pets: "paw",
  charging: "power-plug-outline",
  restaurant: "silverware-fork-knife",
  bar: "glass-cocktail",
  kitchen: "stove",
  beach: "beach",
  wheelchair: "wheelchair-accessibility",
  firstaid: "medical-bag",
  lifeguard: "lifebuoy",
  camping: "campfire",
  hall: "home-group",
  cards: "credit-card-outline",
  generator: "flash",
  water: "cup-water",
  lockers: "locker",
  rooms: "bed",
};
