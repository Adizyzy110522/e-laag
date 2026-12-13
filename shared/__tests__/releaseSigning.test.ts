import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// A CommonJS file, because Expo loads config plugins with require().
const { addReleaseSigning, APPLY_LINE } = createRequire(import.meta.url)("../android/releaseSigning.cjs") as {
  addReleaseSigning: (gradle: string) => string;
  APPLY_LINE: string;
};

const GRADLE = "android {\n    buildTypes {}\n}\n\ndependencies {\n}\n";

describe("addReleaseSigning", () => {
  it("applies the shared signing file at the end of app/build.gradle", () => {
    const out = addReleaseSigning(GRADLE);
    expect(out.startsWith(GRADLE)).toBe(true);
    expect(out.trimEnd().endsWith(APPLY_LINE)).toBe(true);
  });

  it("points from android/app to the repo's shared folder", () => {
    expect(APPLY_LINE).toBe('apply from: "../../../shared/android/release-signing.gradle"');
  });

  it("adds the line only once, however many times prebuild runs", () => {
    const once = addReleaseSigning(GRADLE);
    expect(addReleaseSigning(once)).toBe(once);
  });

  it("copes with a build file that doesn't end in a newline", () => {
    const out = addReleaseSigning("dependencies {\n}");
    expect(out).toBe(`dependencies {\n}\n\n${APPLY_LINE}\n`);
  });
});
