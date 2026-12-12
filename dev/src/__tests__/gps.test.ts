import { palette } from "../../../shared/theme";
import { GPS_GREEN, GPS_YELLOW, gpsColor, gpsQuality } from "../map/gps";

describe("GPS quality (as in E-Laag)", () => {
  const now = 100_000;
  it("no fix yet is none", () => expect(gpsQuality(null, null, now)).toBe("none"));
  it("accurate and fresh is good", () => expect(gpsQuality(10, now - 1000, now)).toBe("good"));
  it("fuzzy or a few seconds old is unstable", () => {
    expect(gpsQuality(30, now - 1000, now)).toBe("unstable");
    expect(gpsQuality(10, now - 6000, now)).toBe("unstable");
  });
  it("very fuzzy or stale is low", () => {
    expect(gpsQuality(80, now - 1000, now)).toBe("low");
    expect(gpsQuality(10, now - 20_000, now)).toBe("low");
  });
  it("unknown accuracy is never good", () => expect(gpsQuality(null, now, now)).toBe("unstable"));
  it("the glow is green, yellow or Carmine", () => {
    expect(gpsColor("good")).toBe(GPS_GREEN);
    expect(gpsColor("unstable")).toBe(GPS_YELLOW);
    expect(gpsColor("low")).toBe(palette.carmineLight);
    expect(gpsColor("none")).toBe(palette.charcoal);
  });
});
