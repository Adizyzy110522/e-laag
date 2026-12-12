import { REGION_BOUNDS } from "../../../shared/places";
import { nextZoom, panCenter, ZOOM_MAX, ZOOM_MIN } from "../map/nav";

describe("map nav", () => {
  const view = [124.7, 10.3, 124.9, 10.5] as const;

  it("moving right shifts the centre a third of the width", () => {
    const [lng, lat] = panCenter([...view], "right");
    expect(lng).toBeCloseTo(124.8 + 0.2 / 3, 4);
    expect(lat).toBeCloseTo(10.4, 4);
  });

  it("moving up raises the centre a third of the height", () => {
    const [lng, lat] = panCenter([...view], "up");
    expect(lng).toBeCloseTo(124.8, 4);
    expect(lat).toBeCloseTo(10.4 + 0.2 / 3, 4);
  });

  it("left and down go the other way", () => {
    expect(panCenter([...view], "left")[0]).toBeCloseTo(124.8 - 0.2 / 3, 4);
    expect(panCenter([...view], "down")[1]).toBeCloseTo(10.4 - 0.2 / 3, 4);
  });

  it("never leaves the region", () => {
    const [lng] = panCenter([126.0, 10.3, 126.1, 10.5], "right");
    expect(lng).toBeLessThanOrEqual(REGION_BOUNDS[2]);
    const [, lat] = panCenter([124.7, 9.9, 124.9, 9.95], "down");
    expect(lat).toBeGreaterThanOrEqual(REGION_BOUNDS[1]);
  });

  it("zoom steps one level and stays within limits", () => {
    expect(nextZoom(15, 1)).toBe(16);
    expect(nextZoom(10, -1)).toBe(9);
    expect(nextZoom(ZOOM_MAX, 1)).toBe(ZOOM_MAX);
    expect(nextZoom(ZOOM_MIN, -1)).toBe(ZOOM_MIN);
    expect(nextZoom(15.4, 1)).toBe(16); // a pinch leaves fractions; a step lands on a whole level
  });
});
