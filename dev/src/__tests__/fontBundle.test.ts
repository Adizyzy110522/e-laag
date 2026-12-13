import { readFileSync } from "fs";
import { join } from "path";

// Each @expo-google-fonts package's main entry pulls in every weight it has, so the app imports
// only the weights it uses, straight from their own folders.
const layout = readFileSync(join(__dirname, "../../app/_layout.tsx"), "utf8");

test("the app imports single font weights, never a whole font package", () => {
  const whole = layout.match(/from\s+["']@expo-google-fonts\/[a-z-]+["']/g) ?? [];
  expect(whole).toEqual([]);
});
