import { amenityCatalog, knownAmenities } from "../catalog";

describe("amenity catalog", () => {
  it("has all 24 amenities Dev can tick, with the same labels and icons", () => {
    expect(Object.keys(amenityCatalog)).toHaveLength(24);
    expect(amenityCatalog.beach).toEqual({ label: "Beach access", icon: "beach" });
    expect(amenityCatalog.wifi).toEqual({ label: "Wi-Fi", icon: "wifi" });
  });

  it("drops amenity keys E-Laag doesn't know, instead of crashing", () => {
    expect(knownAmenities(["wifi", "laser", "beach"])).toEqual(["wifi", "beach"]);
  });
});
