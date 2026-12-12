import { describe, expect, it } from "vitest";
import { newPlaceId } from "../src/ids";

describe("newPlaceId", () => {
  it("area, a slug of the name, and a 4-char suffix", () => {
    const id = newPlaceId("bato", "Kuya's Grill & Bar!", () => 0);
    expect(id).toMatch(/^bato-kuyas-grill-bar-[0-9a-z]{4}$/);
    expect(id).toBe("bato-kuyas-grill-bar-0000");
  });

  it("a blank or symbol-only name becomes 'place'", () => {
    expect(newPlaceId("bato", "  ", () => 0)).toBe("bato-place-0000");
    expect(newPlaceId("bato", "!!!", () => 0)).toBe("bato-place-0000");
  });

  it("accents are kept as plain letters and long names are cut to 40", () => {
    expect(newPlaceId("matalom", "Café Niño", () => 0)).toBe("matalom-cafe-nino-0000");
    const slug = newPlaceId("bato", "a".repeat(30) + " " + "b".repeat(30), () => 0).slice("bato-".length, -5);
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith("-")).toBe(false);
  });

  it("the suffix uses the random source", () => {
    expect(newPlaceId("bato", "x", () => 0.999999)).toMatch(/^bato-x-zz[0-9a-z]{2}$/);
  });
});
