import { describe, expect, it } from "vitest";
import { validateInquiry } from "../inquiries";

const base = { source: "main", kind: "app_bug", name: "", message: " Hi " };

describe("validateInquiry", () => {
  it("accepts an E-Laag report with no name and trims the message", () => {
    const r = validateInquiry(base);
    expect(r).toEqual({ ok: true, inquiry: { source: "main", kind: "app_bug", name: "", message: "Hi" } });
  });

  it("trims the name too", () => {
    const r = validateInquiry({ ...base, name: "  Ana " });
    expect(r.ok && r.inquiry.name).toBe("Ana");
  });

  it("rejects a message that is only spaces", () => {
    const r = validateInquiry({ ...base, message: "   " });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.message).toBeTruthy();
  });

  it("rejects a name over 80 and a message over 2000 characters", () => {
    const longName = validateInquiry({ ...base, name: "a".repeat(81) });
    expect(!longName.ok && longName.errors.name).toBeTruthy();
    const longMsg = validateInquiry({ ...base, message: "a".repeat(2001) });
    expect(!longMsg.ok && longMsg.errors.message).toBeTruthy();
    expect(validateInquiry({ ...base, name: "a".repeat(80), message: "a".repeat(2000) }).ok).toBe(true);
  });

  it("rejects an unknown source or kind", () => {
    const s = validateInquiry({ ...base, source: "web" });
    expect(!s.ok && s.errors.source).toBeTruthy();
    const k = validateInquiry({ ...base, kind: "spam" });
    expect(!k.ok && k.errors.kind).toBeTruthy();
  });

  it("rejects things that aren't an object", () => {
    for (const bad of [null, "hi", 3, []]) expect(validateInquiry(bad).ok).toBe(false);
  });

  it("rejects a non-string name or message", () => {
    expect(validateInquiry({ ...base, name: 5 }).ok).toBe(false);
    expect(validateInquiry({ ...base, message: undefined }).ok).toBe(false);
  });

  it("keeps a placeId, drops an empty one, and rejects one over 100 characters", () => {
    const kept = validateInquiry({ ...base, kind: "place_update", placeId: "bato-1" });
    expect(kept.ok && kept.inquiry.placeId).toBe("bato-1");
    const empty = validateInquiry({ ...base, placeId: "" });
    expect(empty.ok && "placeId" in empty.inquiry).toBe(false);
    const long = validateInquiry({ ...base, placeId: "a".repeat(101) });
    expect(!long.ok && long.errors.placeId).toBeTruthy();
  });

  it("accepts an Overseer establishment update", () => {
    expect(validateInquiry({ ...base, source: "overseer", kind: "establishment_update" }).ok).toBe(true);
  });
});
