import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { darkTheme, easeBezier, lightTheme, palette, type } from "../theme";
import { AMENITY_KEYS, AMENITY_LABELS } from "../places";

describe("shared theme", () => {
  it("tokens match the Cazmire palette", () => {
    expect(palette.carbon).toBe("#171717");
    expect(palette.parchment).toBe("#F6F4F1");
    expect(palette.carmine).toBe("#B72133");
    expect(darkTheme.background).toBe(palette.carbon);
    expect(type.label.textTransform).toBe("uppercase");
    expect([...easeBezier]).toEqual([0.22, 1, 0.36, 1]);
  });

  it("has the matte green for Dev being online", () => {
    expect(palette.sage).toBe("#4F8A68");
    expect(palette.sageLight).toBe("#6FA585");
    expect(lightTheme.online).toBe("#4F8A68");
    expect(darkTheme.online).toBe("#6FA585");
  });

  // Until Step 2 points E-Laag at this file, both copies must stay identical.
  it("tokens equal E-Laag's", () => {
    const brand = readFileSync(join(import.meta.dirname, "..", "..", "mobile", "src", "theme", "brand.ts"), "utf8");
    for (const [key, value] of Object.entries(palette)) {
      expect(brand, key).toContain(`${key}: "${value}"`);
    }
  });
});

describe("amenity labels", () => {
  it("every amenity has a label", () => {
    expect(Object.keys(AMENITY_LABELS)).toEqual([...AMENITY_KEYS]);
    expect(AMENITY_LABELS.wifi).toBe("Wi-Fi");
    expect(AMENITY_LABELS.pets).toBe("Pet friendly");
  });
});
