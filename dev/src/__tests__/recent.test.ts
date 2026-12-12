import { recentlyChanged } from "../recent";
import { places as samples } from "../../../mobile/src/data/mock";

describe("recently changed", () => {
  it("puts changed places first, newest first, then the rest in list order", () => {
    const out = recentlyChanged(samples, { "bato-2": 100, "hilongos-1": 200 });
    expect(out.slice(0, 3).map((p) => p.id)).toEqual(["hilongos-1", "bato-2", "matalom-1"]);
    expect(out).toHaveLength(24);
  });

  it("can be capped", () => {
    expect(recentlyChanged(samples, {}, 5)).toHaveLength(5);
  });
});
