import type { AmenityKey } from "./catalog";
import { dateKey } from "./events";
import type { Event } from "../../../shared/events";

// `logo` is the town's municipal logo, shown as its badge on Home. Optional: until a town has
// one (set in Dev's Municipalities), its badge shows a placeholder.
export type Area = { id: string; name: string; image: string; logo?: string };

export type PlaceType =
  | "Restobar"
  | "Resort"
  | "Nature Spot"
  | "Restaurant"
  | "Food Hub"
  | "Public Spot"
  | "Religious Site";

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

// Sample photos for development only. Real photos will come from R2.
const img = (seed: string, w = 900, h = 700) =>
  `https://picsum.photos/seed/${seed}/${w}/${h}`;

// Sample towns behind the sample places below. The real town list comes from Dev (see towns.ts).
const areas: Area[] = ["Matalom", "Bato", "Hilongos"].map((n) => ({
  id: n.toLowerCase(),
  name: n,
  image: img(n, 900, 500),
}));

const types: PlaceType[] = [
  "Resort",
  "Restobar",
  "Nature Spot",
  "Restaurant",
  "Food Hub",
  "Public Spot",
  "Religious Site",
  "Resort",
];
const allAmenities: AmenityKey[] = [
  "wifi",
  "restrooms",
  "parking",
  "pool",
  "cottages",
  "shower",
  "aircon",
  "videoke",
];
// Extra facilities the amenity icons don't cover (the icons already say cottages, pool, etc.)
const allFacilities = [
  "Basketball court",
  "Boat rental",
  "Fishing area",
  "Viewing deck",
  "Picnic tables",
  "Souvenir shop",
];

// Sample places, kept only as test fixtures (and the tests' stand-in for the built-in snapshot).
// The app itself reads places through usePlaces() in src/data/places.tsx.
export const places: Place[] = areas.flatMap((a, ai) =>
  Array.from({ length: 8 }, (_, i): Place => {
    const id = `${a.id}-${i + 1}`;
    const category = types[i];
    const night = category === "Restobar" || category === "Food Hub";
    const daily = i % 3 === 0;
    const day = { label: "Daytime", time: "8:00 AM – 5:00 PM" };
    return {
      id,
      areaId: a.id,
      category,
      name: `Sample ${category} ${i + 1}`,
      images: Array.from({ length: 7 }, (_, k) => img(`${id}-${k}`)),
      location: {
        lat: 10.35 + ai * 0.03 + i * 0.004,
        lng: 124.78 + ai * 0.02 + i * 0.004,
        address: `Sample Street ${i + 1}, ${a.name}, Leyte`,
        landmark: "Near the town plaza, beside the blue gate.",
      },
      hours: night
        ? [day, { label: "Nighttime", time: "6:00 PM – 12:00 AM" }]
        : [day],
      openDays: daily ? [0, 1, 2, 3, 4, 5, 6] : [0, 2, 3, 4, 5, 6],
      availabilityNote: daily ? "Open daily" : "Closed every Monday",
      amenities: allAmenities.filter((_, k) => k < 2 || (k + i) % 2 === 0),
      facilities: allFacilities.slice(0, 3 + (i % 4)),
      fees: [
        { label: "Entrance (adult)", amount: "₱50" },
        { label: "Entrance (kids)", amount: "₱20" },
        { label: "Corkage", amount: "₱150" },
        { label: "Parking", amount: "₱30" },
      ],
      policies: [
        "Pets are allowed on a leash.",
        "No outside speakers or karaoke.",
        "Please keep the area clean.",
        "No glass bottles near the pool.",
      ],
      contact: {
        phones: ["0900 000 0000", "0911 000 0000"],
        facebook: "https://facebook.com/sample",
      },
      verified: "November 1, 2026",
    };
  }),
);

export const getPlace = (id?: string) => places.find((p) => p.id === id);

// A date `n` days from today (negative = in the past), so the sample events are
// always current while developing.
const addDays = (n: number) => {
  const d = new Date();
  return dateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
};

// Sample events for development, in the shape Dev saves. Three are on today, one has ended,
// one is next week.
export const events: Event[] = [
  {
    id: "bato-fiesta",
    areaId: "bato",
    title: "Bato Town Fiesta",
    images: [img("bato-fiesta", 900, 500), img("bato-fiesta-2", 900, 500)],
    start: addDays(-4),
    end: addDays(9),
    details: "Two weeks of street dancing, a night market and a fluvial parade for the town's patron saint.",
    activities: [
      { title: "Fluvial Parade", date: addDays(0), time: "08:00", endTime: "11:00", venue: "Bato Port", image: img("bato-parade", 900, 500), featured: true },
      { title: "Night Market", date: addDays(0), time: "18:00", endTime: "02:00", venue: "Town Plaza" },
      { title: "Street Dancing", date: addDays(1), time: "14:00", venue: "Main Street" },
    ],
    partnerPlaceIds: ["bato-2"],
    sponsors: ["Sample Sponsor A", "Sample Sponsor B"],
  },
  {
    id: "matalom-food-bazaar",
    areaId: "matalom",
    title: "Food Bazaar by the Sea",
    images: [img("matalom-bazaar", 900, 500)],
    start: addDays(-1),
    end: addDays(2),
    details: "Local food stalls and live music by the bay.",
    activities: [{ title: "Food Stall Crawl", date: addDays(0), time: "16:00", venue: "Bazaar Grounds" }],
    partnerPlaceIds: ["matalom-5"],
    sponsors: [],
  },
  {
    id: "hilongos-night-market",
    areaId: "hilongos",
    title: "Hilongos Night Market",
    images: [img("hilongos-market", 900, 500)],
    start: addDays(0),
    end: addDays(0),
    details: "",
    activities: [],
    partnerPlaceIds: [],
    sponsors: [],
  },
  {
    id: "bato-fun-run",
    areaId: "bato",
    title: "Bato Fun Run",
    images: [img("bato-run", 900, 500)],
    start: addDays(-20),
    end: addDays(-19),
    details: "",
    activities: [],
    partnerPlaceIds: [],
    sponsors: [],
  },
  {
    id: "matalom-beach-cleanup",
    areaId: "matalom",
    title: "Matalom Beach Cleanup",
    images: [],
    start: addDays(7),
    end: addDays(7),
    details: "",
    activities: [],
    partnerPlaceIds: [],
    sponsors: [],
  },
];
