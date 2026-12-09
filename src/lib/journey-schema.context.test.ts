// @vitest-environment node
import { describe, expect, it } from "vitest";
import { sanitizeFirstTouchContext, sanitizeJourney } from "./journey-schema";

const journey = (first?: unknown) => ({
  v: 1,
  pages: [{ p: "/start", at: 1_765_000_000_000 }],
  clicks: { hero_book_call: 1 },
  ...(first === undefined ? {} : { first }),
});

const context = () => ({
  landing: "/start",
  referrer: { origin: "https://www.linkedin.com", category: "social" },
});

describe("sanitizeFirstTouchContext (the server's check of an untrusted context)", () => {
  it("accepts a valid context as it is", () => {
    expect(sanitizeFirstTouchContext(context())).toEqual(context());
  });

  it("accepts a landing alone, a referrer alone, and nothing at all", () => {
    expect(sanitizeFirstTouchContext({ landing: "/" })).toEqual({ landing: "/" });
    expect(sanitizeFirstTouchContext({ referrer: { origin: "https://example.org", category: "other" } })).toEqual({
      referrer: { origin: "https://example.org", category: "other" },
    });
    expect(sanitizeFirstTouchContext({})).toEqual({});
  });

  it("strips keys it doesn't know, at every level", () => {
    const input = {
      ...context(),
      utm_source: "x",
      email: "a@b.com",
      referrer: { ...context().referrer, href: "https://www.linkedin.com/feed?trk=1", path: "/feed" },
    };
    expect(sanitizeFirstTouchContext(input)).toEqual(context());
  });

  it("works out the category itself instead of trusting the browser's", () => {
    expect(
      sanitizeFirstTouchContext({ referrer: { origin: "https://www.google.com", category: "ai" } }),
    ).toEqual({ referrer: { origin: "https://www.google.com", category: "search" } });
    expect(sanitizeFirstTouchContext({ referrer: { origin: "https://chatgpt.com" } })).toEqual({
      referrer: { origin: "https://chatgpt.com", category: "ai" },
    });
    expect(
      sanitizeFirstTouchContext({ referrer: { origin: "https://example.org", category: "<script>alert(1)</script>" } }),
    ).toEqual({ referrer: { origin: "https://example.org", category: "other" } });
  });

  it.each([
    "/s/abc123",
    "/api/contact",
    "/made-up",
    "/start?utm_source=x",
    "/start#top",
    "/start/",
    "https://www.sarisari.design/start",
    "//evil.example.org",
    "",
    `/${"x".repeat(200)}`,
    5,
    null,
    {},
    ["/start"],
  ])("rejects the landing %j", (landing) => {
    expect(sanitizeFirstTouchContext({ ...context(), landing })).toBeNull();
  });

  it.each([
    ["a path", "https://www.linkedin.com/feed"],
    ["a trailing slash", "https://www.linkedin.com/"],
    ["a query string", "https://www.linkedin.com?trk=secret"],
    ["a hash", "https://www.linkedin.com#x"],
    ["credentials", "https://user:pass@www.linkedin.com"],
    ["a user name", "https://user@www.linkedin.com"],
    ["uppercase (not the canonical origin)", "https://WWW.LinkedIn.com"],
    ["an explicit default port", "https://www.linkedin.com:443"],
    ["a non-default port", "https://www.linkedin.com:8443"],
    ["javascript:", "javascript:alert(1)"],
    ["data:", "data:text/html,x"],
    ["an app scheme", "android-app://com.linkedin.android"],
    ["no scheme", "www.linkedin.com"],
    ["localhost", "http://localhost"],
    ["an IPv4 address", "http://10.0.0.5"],
    ["an IPv6 address", "http://[::1]"],
    ["an intranet host", "http://jira"],
    ["an .internal host", "https://wiki.corp.internal"],
    ["surrounding space", " https://www.linkedin.com "],
    ["a newline", "https://www.linkedin.com\nSet-Cookie: x=1"],
    ["an empty string", ""],
    ["text", "LinkedIn"],
  ])("rejects a referrer origin with %s", (_name, origin) => {
    expect(sanitizeFirstTouchContext({ ...context(), referrer: { origin, category: "social" } })).toBeNull();
  });

  it("rejects an over-long referrer origin", () => {
    const origin = `https://${Array(5).fill("a".repeat(60)).join(".")}.example.org`;
    expect(origin.length).toBeGreaterThan(255);
    expect(sanitizeFirstTouchContext({ referrer: { origin, category: "other" } })).toBeNull();
  });

  it.each([5, null, [], "https://www.linkedin.com", { category: "social" }, { origin: 5 }, { origin: null }])(
    "rejects the referrer %j",
    (referrer) => {
      expect(sanitizeFirstTouchContext({ ...context(), referrer })).toBeNull();
    },
  );

  it.each([null, undefined, "", "context", 7, [], true])("returns null for %j without throwing", (input) => {
    expect(sanitizeFirstTouchContext(input)).toBeNull();
  });

  it("never throws on a hostile object, and is not fooled by prototype keys", () => {
    const hostile = new Proxy(
      {},
      {
        get() {
          throw new Error("boom");
        },
      },
    );
    expect(sanitizeFirstTouchContext(hostile)).toBeNull();
    const parsed: unknown = JSON.parse('{"landing":"/start","__proto__":{"polluted":true},"constructor":{"x":1}}');
    expect(sanitizeFirstTouchContext(parsed)).toEqual({ landing: "/start" });
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });
});

describe("sanitizeJourney with a first-touch context", () => {
  it("keeps a valid context", () => {
    expect(sanitizeJourney(journey(context()))).toEqual(journey(context()));
  });

  it("still accepts a journey without one, and leaves the key out", () => {
    const result = sanitizeJourney(journey());
    expect(result).toEqual(journey());
    expect("first" in result!).toBe(false);
  });

  it("leaves out an empty context", () => {
    const result = sanitizeJourney(journey({}));
    expect(result).toEqual(journey());
    expect("first" in result!).toBe(false);
  });

  it("strips unknown keys and corrects the category", () => {
    const first = { landing: "/", raw: "https://x.test/?q=1", referrer: { origin: "https://t.co", category: "search", path: "/abc" } };
    expect(sanitizeJourney(journey(first))?.first).toEqual({
      landing: "/",
      referrer: { origin: "https://t.co", category: "social" },
    });
  });

  it.each([
    ["a private landing", { landing: "/s/abc123" }],
    ["a landing with a query", { landing: "/start?email=a%40b.com" }],
    ["a referrer with a path", { referrer: { origin: "https://www.google.com/search?q=secret", category: "search" } }],
    ["a referrer with credentials", { referrer: { origin: "https://u:p@example.org", category: "other" } }],
    ["a non-http referrer", { referrer: { origin: "javascript:alert(1)", category: "other" } }],
    ["a context that is not an object", "landing=/start"],
    ["a null context", null],
    ["a list", [context()]],
  ])("rejects the whole journey for %s", (_name, first) => {
    expect(sanitizeJourney(journey(first))).toBeNull();
  });
});
