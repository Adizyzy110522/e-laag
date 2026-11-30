import { swipeClaims, swipeTab } from "../swipeTab";

describe("swipeTab", () => {
  it("a long swipe left on Images opens Details", () => expect(swipeTab("images", -80, 0)).toBe("details"));
  it("a quick flick left on Images opens Details", () => expect(swipeTab("images", -20, -0.6)).toBe("details"));
  it("a swipe right on Details goes back to Images", () => expect(swipeTab("details", 80, 0)).toBe("images"));
  it("no tab to the left of Images: stays", () => expect(swipeTab("images", 80, 0)).toBe("images"));
  it("no tab to the right of Details: stays", () => expect(swipeTab("details", -80, 0)).toBe("details"));
  it("a short, slow move doesn't switch", () => expect(swipeTab("images", -30, -0.1)).toBe("images"));
  it("dragged left on Details, then flicked back right at release: stays", () =>
    expect(swipeTab("details", -150, 0.5)).toBe("details"));
  it("dragged right on Images, then flicked back left at release: stays", () =>
    expect(swipeTab("images", 150, -0.5)).toBe("images"));
});

describe("swipeClaims", () => {
  it("claims a clearly sideways move", () => expect(swipeClaims(40, 10)).toBe(true));
  it("ignores a tiny move", () => expect(swipeClaims(10, 2)).toBe(false));
  it("ignores a diagonal move (leaves it to scrolling)", () => expect(swipeClaims(40, 35)).toBe(false));
  it("ignores a vertical scroll", () => expect(swipeClaims(5, 80)).toBe(false));
});
