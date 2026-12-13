import { describe, expect, it } from "vitest";
import { validatePlace } from "../places";

// A complete place, shaped just like E-Laag's sample data.
const full = {
  areaId: "matalom",
  name: "  Seaside Cove  ",
  category: "Resort",
  images: ["https://example.com/a.jpg"],
  location: { lat: 10.28, lng: 124.79, address: "Brgy. Poblacion, Matalom", landmark: "Near the plaza" },
  hours: [{ label: "Daytime", time: "8:00 AM – 5:00 PM" }],
  openDays: [0, 1, 2, 3, 4, 5, 6],
  availabilityNote: "Closed on fiesta day",
  amenities: ["wifi", "pool"],
  facilities: ["Cottages"],
  fees: [{ label: "Entrance", amount: "₱50" }],
  policies: ["No pets"],
  contact: { phones: ["0917 000 0000"], facebook: "seasidecove" },
  verified: "Dec 2026",
};

// Only what the owner must fill in.
const minimal = {
  areaId: "bato",
  name: "Bato Plaza",
  category: "Public Spot",
  location: { lat: 10.33, lng: 124.79, address: "Poblacion, Bato" },
};

// Shorthand: validate and hand back the errors (or {} when it passed).
const errorsOf = (input: unknown) => {
  const r = validatePlace(input);
  return r.ok ? {} : r.errors;
};

describe("validatePlace", () => {
  it("accepts any town when no town list is given, and checks it when one is", () => {
    expect(validatePlace({ ...minimal, areaId: "tabango" }).ok).toBe(true);
    expect(validatePlace({ ...minimal, areaId: "tabango" }, ["matalom"])).toMatchObject({ ok: false, errors: { areaId: "Unknown town." } });
    expect(validatePlace({ ...minimal, areaId: "tabango" }, ["matalom", "tabango"]).ok).toBe(true);
    expect(errorsOf({ ...minimal, areaId: 7 })).toHaveProperty("areaId");
  });

  it("valid sample passes and is normalised", () => {
    const a = validatePlace(full);
    expect(a.ok).toBe(true);
    if (a.ok) {
      expect(a.place.name).toBe("Seaside Cove");
      expect(a.place.amenities).toEqual(["wifi", "pool"]);
      expect(a.place.contact.facebook).toBe("seasidecove");
    }

    const b = validatePlace(minimal);
    expect(b.ok).toBe(true);
    if (b.ok) {
      expect(b.place.images).toEqual([]);
      expect(b.place.hours).toEqual([]);
      expect(b.place.openDays).toEqual([]);
      expect(b.place.amenities).toEqual([]);
      expect(b.place.facilities).toEqual([]);
      expect(b.place.fees).toEqual([]);
      expect(b.place.policies).toEqual([]);
      expect(b.place.contact.phones).toEqual([]);
      expect(b.place.location.landmark).toBe("");
      expect(b.place.verified).toBe("");
    }
  });

  it("required fields", () => {
    expect(errorsOf({ ...minimal, name: undefined })).toHaveProperty("name");
    expect(errorsOf({ ...minimal, name: "   " })).toHaveProperty("name");
    expect(errorsOf({ ...minimal, category: undefined })).toHaveProperty("category");
    expect(errorsOf({ ...minimal, areaId: undefined })).toHaveProperty("areaId");
    expect(errorsOf({ ...minimal, location: { lng: 124.79, address: "x" } })).toHaveProperty("location.lat");
    expect(errorsOf({ ...minimal, location: { lat: 10.33, address: "x" } })).toHaveProperty("location.lng");
    expect(errorsOf({ ...minimal, location: { lat: NaN, lng: 124.79, address: "x" } })).toHaveProperty("location.lat");
    expect(errorsOf({ ...minimal, location: { lat: 10.33, lng: 124.79, address: "  " } })).toHaveProperty(
      "location.address",
    );
    expect(errorsOf({ ...minimal, location: { lat: 10.33, lng: 124.79 } })).toHaveProperty("location.address");
    expect(errorsOf({ ...minimal, location: undefined })).toHaveProperty("location.address");
  });

  it("pin must be inside Region 8", () => {
    const manila = errorsOf({ ...minimal, location: { lat: 14.6, lng: 121.0, address: "Manila" } });
    expect(manila["location.lat"] ?? manila["location"]).toBeDefined();
    expect(validatePlace({ ...minimal, location: { lat: 10.35, lng: 124.78, address: "x" } }).ok).toBe(true);
  });

  it("unknown area / type / amenity rejected", () => {
    expect(validatePlace({ ...minimal, areaId: "cebu" }, ["matalom", "bato"])).toMatchObject({ ok: false, errors: { areaId: "Unknown town." } });
    expect(errorsOf({ ...minimal, category: "Mall" })).toHaveProperty("category");
    expect(errorsOf({ ...minimal, amenities: ["wifi", "jacuzzi"] })).toHaveProperty("amenities");
  });

  it("wrong shapes rejected", () => {
    expect(errorsOf({ ...minimal, openDays: [7] })).toHaveProperty("openDays");
    expect(errorsOf({ ...minimal, hours: [{ label: "x" }] })).toHaveProperty("hours");
    expect(errorsOf({ ...minimal, fees: "free" })).toHaveProperty("fees");
    expect(errorsOf({ ...minimal, contact: { phones: "0917" } })).toHaveProperty("contact.phones");
  });

  it("non-object input", () => {
    expect(validatePlace(null).ok).toBe(false);
    expect(validatePlace("x").ok).toBe(false);
    expect(validatePlace([]).ok).toBe(false);
  });
});

describe("validatePlace tidies list rows", () => {
  it("drops blank rows and repeats", () => {
    const r = validatePlace({
      ...minimal,
      images: ["", "  ", "https://example.com/a.jpg"],
      facilities: ["Cottages", "  ", ""],
      policies: [" "],
      hours: [{ label: " ", time: "" }, { label: "Daytime", time: "8–5" }],
      fees: [{ label: "", amount: "  " }, { label: "Entrance", amount: "₱50" }],
      contact: { phones: ["", "0917"] },
      openDays: [1, 1, 2],
      amenities: ["wifi", "wifi", "pool"],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.place.images).toEqual(["https://example.com/a.jpg"]);
    expect(r.place.facilities).toEqual(["Cottages"]);
    expect(r.place.policies).toEqual([]);
    expect(r.place.hours).toEqual([{ label: "Daytime", time: "8–5" }]);
    expect(r.place.fees).toEqual([{ label: "Entrance", amount: "₱50" }]);
    expect(r.place.contact.phones).toEqual(["0917"]);
    expect(r.place.openDays).toEqual([1, 2]);
    expect(r.place.amenities).toEqual(["wifi", "pool"]);
  });
});

describe("pin outside the region", () => {
  it("is reported on both lat and lng, so either field can show it", () => {
    const e = errorsOf({ ...minimal, location: { lat: 14.6, lng: 121.0, address: "Manila" } });
    expect(e["location.lat"]).toBeDefined();
    expect(e["location.lng"]).toBeDefined();
  });
});

import { AMENITY_ICONS, AMENITY_KEYS, AMENITY_LABELS } from "../places";

describe("amenities", () => {
  it("has the old ten first, then the new ones, each with a label and an icon", () => {
    expect(AMENITY_KEYS).toHaveLength(24);
    expect(AMENITY_KEYS.slice(0, 10)).toEqual(["wifi", "restrooms", "parking", "pool", "cottages", "shower", "aircon", "videoke", "pets", "charging"]);
    for (const k of AMENITY_KEYS) {
      expect(AMENITY_LABELS[k]).toBeTruthy();
      expect(AMENITY_ICONS[k]).toBeTruthy();
    }
  });

  it("uses the same icons E-Laag already draws", () => {
    expect(AMENITY_ICONS.wifi).toBe("wifi");
    expect(AMENITY_ICONS.restrooms).toBe("toilet");
    expect(AMENITY_ICONS.cottages).toBe("tent");
    expect(AMENITY_ICONS.charging).toBe("power-plug-outline");
  });
});
