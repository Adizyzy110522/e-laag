import { breakAfterHyphens } from "../breakAfterHyphens";

const ZWSP = "​"; // invisible "a line may break here" mark

it("lets a hyphenated word wrap after its hyphen", () => {
  expect(breakAfterHyphens("Air-conditioned")).toBe(`Air-${ZWSP}conditioned`);
});

it("handles every hyphen", () => {
  expect(breakAfterHyphens("a-b-c")).toBe(`a-${ZWSP}b-${ZWSP}c`);
});

it("leaves labels without hyphens alone", () => {
  expect(breakAfterHyphens("Swimming pool")).toBe("Swimming pool");
});
