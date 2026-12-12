import { validatePlace, type AmenityKey, type Place } from "../../shared/places";

// What the editor holds while the owner types. Numbers are kept as the text typed, so a
// half-written "10." doesn't jump around; they're turned into numbers only when saving.
export type PlaceForm = {
  name: string;
  category: string; // "" until a type is picked
  areaId: string; // "" until an area is picked
  address: string;
  landmark: string;
  lat: string;
  lng: string;
  hours: { label: string; time: string }[];
  openDays: number[];
  availabilityNote: string;
  amenities: AmenityKey[];
  facilities: string[];
  fees: { label: string; amount: string }[];
  policies: string[];
  phones: string[];
  facebook: string;
  verified: string;
  images: string[]; // photo addresses; the first is the cover
};

export const emptyForm = (): PlaceForm => ({
  name: "",
  category: "",
  areaId: "",
  address: "",
  landmark: "",
  lat: "",
  lng: "",
  hours: [],
  openDays: [],
  availabilityNote: "",
  amenities: [],
  facilities: [],
  fees: [],
  policies: [],
  phones: [],
  facebook: "",
  verified: "",
  images: [],
});

export const toForm = (p: Place): PlaceForm => ({
  name: p.name,
  category: p.category,
  areaId: p.areaId,
  address: p.location.address,
  landmark: p.location.landmark,
  lat: String(p.location.lat),
  lng: String(p.location.lng),
  hours: p.hours.map((h) => ({ ...h })),
  openDays: [...p.openDays],
  availabilityNote: p.availabilityNote ?? "",
  amenities: [...p.amenities],
  facilities: [...p.facilities],
  fees: p.fees.map((f) => ({ ...f })),
  policies: [...p.policies],
  phones: [...p.contact.phones],
  facebook: p.contact.facebook ?? "",
  verified: p.verified,
  images: [...p.images],
});

// Typed text → number. Blank, "10,35" or letters become NaN, so the shared check flags them.
const num = (s: string) => (s.trim() === "" ? NaN : Number(s.trim()));

// The form as a place for validatePlace and the data store. The id is never sent (it comes
// from the URL); the photos are, since the editor now manages them.
export const fromForm = (f: PlaceForm): unknown => ({
  areaId: f.areaId,
  name: f.name,
  category: f.category,
  location: { lat: num(f.lat), lng: num(f.lng), address: f.address, landmark: f.landmark },
  hours: f.hours,
  openDays: f.openDays,
  availabilityNote: f.availabilityNote,
  amenities: f.amenities,
  facilities: f.facilities,
  fees: f.fees,
  policies: f.policies,
  contact: { phones: f.phones, facebook: f.facebook },
  verified: f.verified,
  images: f.images,
});

// The shared check's messages for this form, keyed by field ("name", "location.lat"…).
export function formErrors(f: PlaceForm): Record<string, string> {
  const r = validatePlace(fromForm(f));
  return r.ok ? {} : r.errors;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// "December 11, 2026": the same style as the existing verified dates.
export const todayLabel = (now: Date) => `${MONTHS[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
