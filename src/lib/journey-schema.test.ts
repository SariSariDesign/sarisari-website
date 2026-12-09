// @vitest-environment node
import { describe, expect, it } from "vitest";
import { journeyPayloadSchema, sanitizeJourney } from "./journey-schema";

const valid = () => ({
  v: 1,
  pages: [
    { p: "/", at: 1_765_000_000_000 },
    { p: "/work", at: 1_765_000_005_000 },
    { p: "/thank-you/the-audit", at: 1_765_000_009_000 },
  ],
  clicks: { hero_book_call: 2, nav_work: 1 },
});

describe("sanitizeJourney", () => {
  it("accepts a valid payload as it is", () => {
    expect(sanitizeJourney(valid())).toEqual(valid());
    expect(journeyPayloadSchema.safeParse(valid()).success).toBe(true);
  });

  it("accepts an empty journey and the largest allowed one", () => {
    expect(sanitizeJourney({ v: 1, pages: [], clicks: {} })).toEqual({ v: 1, pages: [], clicks: {} });
    const pages = Array.from({ length: 25 }, (_, i) => ({ p: "/start", at: i }));
    const clicks = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`label_${i}`, 1000]));
    expect(sanitizeJourney({ v: 1, pages, clicks })).toEqual({ v: 1, pages, clicks });
  });

  it("strips keys it doesn't know, at every level", () => {
    const input = {
      ...valid(),
      email: "a@b.com",
      pages: [{ p: "/", at: 5, title: "Home", href: "https://x.test/?email=a%40b.com" }],
    };
    expect(sanitizeJourney(input)).toEqual({ v: 1, pages: [{ p: "/", at: 5 }], clicks: valid().clicks });
  });

  it.each([2, 0, "1", null, undefined])("rejects version %j", (v) => {
    expect(sanitizeJourney({ ...valid(), v })).toBeNull();
  });

  it("rejects more than 25 pages", () => {
    const pages = Array.from({ length: 26 }, (_, i) => ({ p: "/", at: i }));
    expect(sanitizeJourney({ ...valid(), pages })).toBeNull();
  });

  it.each(["/s/abc", "/api/x", "/work?x=1", "/work#a", "/made-up", "https://evil.test/", "", 5, null])(
    "rejects the page path %j",
    (p) => {
      expect(sanitizeJourney({ ...valid(), pages: [{ p, at: 1 }] })).toBeNull();
    },
  );

  it("rejects an over-long page path", () => {
    expect(sanitizeJourney({ ...valid(), pages: [{ p: `/${"x".repeat(200)}`, at: 1 }] })).toBeNull();
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "5", null, undefined])("rejects the timestamp %j", (at) => {
    expect(sanitizeJourney({ ...valid(), pages: [{ p: "/", at }] })).toBeNull();
  });

  it.each(["Hero Book", "hero-book", "", "x".repeat(65), "a@b.com"])("rejects the click label %j", (label) => {
    expect(sanitizeJourney({ ...valid(), clicks: { [label]: 1 } })).toBeNull();
  });

  it.each([1.5, -1, 1001, "2", null, Number.NaN])("rejects the click count %j", (count) => {
    expect(sanitizeJourney({ ...valid(), clicks: { hero_book_call: count } })).toBeNull();
  });

  it("rejects more than 50 click labels", () => {
    const clicks = Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`label_${i}`, 1]));
    expect(sanitizeJourney({ ...valid(), clicks })).toBeNull();
  });

  it("rejects the wrong shapes", () => {
    expect(sanitizeJourney({ ...valid(), pages: { 0: { p: "/", at: 1 } } })).toBeNull();
    expect(sanitizeJourney({ ...valid(), clicks: [["hero_book_call", 1]] })).toBeNull();
    expect(sanitizeJourney({ v: 1, pages: [] })).toBeNull();
    expect(sanitizeJourney({ v: 1, clicks: {} })).toBeNull();
  });

  it.each([null, undefined, "", "journey", 7, [], true])("returns null for %j without throwing", (input) => {
    expect(sanitizeJourney(input)).toBeNull();
  });

  it("is not fooled by prototype keys in JSON", () => {
    const parsed: unknown = JSON.parse('{"v":1,"pages":[],"clicks":{"__proto__":{"polluted":true},"constructor":3}}');
    const result = sanitizeJourney(parsed);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    // Either refused outright or kept as plain own keys; never a swapped prototype.
    if (result) {
      expect(Object.getPrototypeOf(result.clicks)).toBe(Object.prototype);
      expect(Object.keys(result.clicks)).toEqual(["constructor"]);
      expect(result.clicks.constructor).toBe(3);
    }
  });

  it("refuses oversized input before validating its contents", () => {
    const pages = Array.from({ length: 5000 }, () => ({ p: "/", at: 1 }));
    const clicks = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`l_${i}`, 1]));
    expect(sanitizeJourney({ v: 1, pages, clicks: {} })).toBeNull();
    expect(sanitizeJourney({ v: 1, pages: [], clicks })).toBeNull();
  });

  it("rejects a timestamp too large to be a date", () => {
    expect(sanitizeJourney({ ...valid(), pages: [{ p: "/", at: 8.64e15 + 1 }] })).toBeNull();
  });

  it("never throws on a hostile object", () => {
    const hostile = new Proxy(
      {},
      {
        get() {
          throw new Error("boom");
        },
      },
    );
    expect(sanitizeJourney(hostile)).toBeNull();
  });
});
