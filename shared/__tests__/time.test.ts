import { describe, expect, it } from "vitest";
import { clockText, hoursText, parseHoursText } from "../time";

describe("clock and hours text", () => {
  it("writes clock times the way places show them", () => {
    expect(clockText({ h: 0, m: 0 })).toBe("12:00 AM");
    expect(clockText({ h: 12, m: 30 })).toBe("12:30 PM");
    expect(clockText({ h: 17, m: 5 })).toBe("5:05 PM");
  });

  it("joins opening and closing times with an en dash", () => {
    expect(hoursText({ h: 8, m: 0 }, { h: 17, m: 0 })).toBe("8:00 AM – 5:00 PM");
  });

  it("allows overnight hours", () => {
    expect(hoursText({ h: 18, m: 0 }, { h: 2, m: 0 })).toBe("6:00 PM – 2:00 AM");
  });

  it("reads hours text back", () => {
    expect(parseHoursText("8:00 AM – 5:00 PM")).toEqual({ open: { h: 8, m: 0 }, close: { h: 17, m: 0 } });
    expect(parseHoursText("6:00 PM - 2:00 AM")).toEqual({ open: { h: 18, m: 0 }, close: { h: 2, m: 0 } });
    expect(parseHoursText("12:15 AM – 12:45 PM")).toEqual({ open: { h: 0, m: 15 }, close: { h: 12, m: 45 } });
    expect(parseHoursText("Daytime")).toBeNull();
  });
});
