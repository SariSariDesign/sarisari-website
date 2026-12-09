import { beforeEach, describe, expect, it } from "vitest";
import { resetRecordablePathsForTests, setRecordablePaths } from "@/lib/recordable-paths";
import { PRIVACY_CHOICE_KEY, optOutOfTracking, resetConsentForTests } from "@/lib/tracking";
import {
  REFERRER_CATEGORIES,
  REFERRER_ORIGIN_MAX_LENGTH,
  captureFirstTouch,
  clearFirstTouch,
  firstTouchContext,
  firstTouchUtm,
  resetAttributionForTests,
  sanitizeReferrer,
} from "./attribution";

const PATHS = ["/", "/start", "/work", "/contact", "/thank-you/call"];
const visit = (path: string) => window.history.replaceState(null, "", path);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetConsentForTests();
  resetAttributionForTests();
  resetRecordablePathsForTests();
  setRecordablePaths(PATHS); // what the root layout hands the client components
  (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  visit("/");
});

describe("sanitizeReferrer", () => {
  it("keeps the origin only: no path, query, hash", () => {
    expect(sanitizeReferrer("https://news.example.org/a/private/page?token=abc&email=a%40b.com#frag")).toEqual({
      origin: "https://news.example.org",
      category: "other",
    });
  });

  it("accepts http as well as https, and lowercases the host", () => {
    expect(sanitizeReferrer("http://Blog.Example.ORG/post")).toEqual({
      origin: "http://blog.example.org",
      category: "other",
    });
  });

  it.each([
    ["https://www.google.com/search?q=secret+query", "https://www.google.com", "search"],
    ["https://www.google.co.uk/", "https://www.google.co.uk", "search"],
    ["https://www.bing.com/search?q=x", "https://www.bing.com", "search"],
    ["https://duckduckgo.com/", "https://duckduckgo.com", "search"],
    ["https://www.linkedin.com/feed/update/urn:li:activity:1", "https://www.linkedin.com", "social"],
    ["https://t.co/abc123", "https://t.co", "social"],
    ["https://old.reddit.com/r/startups/comments/x", "https://old.reddit.com", "social"],
    ["https://chatgpt.com/c/1234", "https://chatgpt.com", "ai"],
    ["https://www.perplexity.ai/search/x", "https://www.perplexity.ai", "ai"],
    ["https://gemini.google.com/app/abc", "https://gemini.google.com", "ai"],
    ["https://claude.ai/chat/abc", "https://claude.ai", "ai"],
    ["https://someblog.example.org/", "https://someblog.example.org", "other"],
  ])("labels %s as %s (%s)", (raw, origin, category) => {
    expect(sanitizeReferrer(raw)).toEqual({ origin, category });
  });

  it("is not fooled by look-alike hosts", () => {
    expect(sanitizeReferrer("https://google.com.evil.example.org/")?.category).toBe("other");
    expect(sanitizeReferrer("https://notlinkedin.com/")?.category).toBe("other");
    expect(sanitizeReferrer("https://evilgoogle.com/")?.category).toBe("other");
  });

  it("only ever returns one of the four known categories", () => {
    expect(REFERRER_CATEGORIES).toHaveLength(4);
    for (const host of ["www.google.com", "t.co", "claude.ai", "mail.google.com", "docs.google.com", "example.org"]) {
      expect(REFERRER_CATEGORIES).toContain(sanitizeReferrer(`https://${host}/`)?.category);
    }
  });

  it("does not call other Google products search", () => {
    expect(sanitizeReferrer("https://mail.google.com/mail/u/0/")?.category).toBe("other");
    expect(sanitizeReferrer("https://docs.google.com/document/d/abc")?.category).toBe("other");
  });

  it.each([
    ["credentials (user and password)", "https://user:pass@news.example.org/"],
    ["credentials (user only)", "https://user@news.example.org/"],
    ["an app scheme", "android-app://com.google.android.gm/"],
    ["javascript:", "javascript:alert(1)"],
    ["data:", "data:text/html,<p>x</p>"],
    ["file:", "file:///home/someone/notes.html"],
    ["ftp:", "ftp://files.example.org/"],
    ["a relative URL", "/work?x=1"],
    ["no scheme", "news.example.org/page"],
    ["text", "not a url"],
    ["an empty string", ""],
    ["whitespace", "   "],
    ["localhost", "http://localhost:3000/admin"],
    ["an IPv4 address", "http://192.168.1.10/wiki/Secret_Project"],
    ["a public IPv4 address", "https://8.8.8.8/"],
    ["an IPv6 address", "http://[::1]/"],
    ["a single-label intranet host", "http://jira/browse/SEC-1"],
    ["a .local host", "http://printer.local/"],
    ["a .internal host", "https://wiki.corp.internal/page"],
    ["a home-network host", "http://nas.home.arpa/"],
    ["a .localdomain host", "http://wiki.localdomain/"],
    ["a .private host", "https://git.acme.private/"],
    ["a .intra host", "https://portal.acme.intra/"],
    ["a trailing-dot host", "https://news.example.org./"],
    ["a non-default port", "https://staging.example.org:8443/"],
  ])("drops a referrer with %s", (_name, raw) => {
    expect(sanitizeReferrer(raw)).toBeUndefined();
  });

  it.each([null, undefined, 5, {}, [], true])("drops the non-string %j", (raw) => {
    expect(sanitizeReferrer(raw)).toBeUndefined();
  });

  it("drops an origin longer than the limit", () => {
    expect(REFERRER_ORIGIN_MAX_LENGTH).toBe(255);
    const host = `${Array(5).fill("a".repeat(60)).join(".")}.example.org`; // > 255 with the scheme
    expect(sanitizeReferrer(`https://${host}/`)).toBeUndefined();
  });

  it("drops the site's own origin: arriving from another page of the site is not a referral", () => {
    expect(sanitizeReferrer("https://www.sarisari.design/work", "https://www.sarisari.design")).toBeUndefined();
    expect(sanitizeReferrer("https://www.sarisari.design/work", "https://other.example.org")).toEqual({
      origin: "https://www.sarisari.design",
      category: "other",
    });
  });

  it("never throws on hostile input", () => {
    expect(() => sanitizeReferrer("https://%00/")).not.toThrow();
    expect(() => sanitizeReferrer("https://" + "a".repeat(100_000))).not.toThrow();
  });
});

describe("first-touch context", () => {
  it("is the landing pathname and the referrer's origin and category, nothing more", () => {
    visit("/start?utm_source=linkedin&email=a%40b.com#pricing");
    captureFirstTouch({ referrer: "https://www.linkedin.com/feed/update/urn:li:activity:99?trk=secret" });
    const context = firstTouchContext();
    expect(context).toEqual({
      landing: "/start",
      referrer: { origin: "https://www.linkedin.com", category: "social" },
    });
    const text = JSON.stringify(context);
    for (const leak of ["utm_source", "email", "a%40b.com", "pricing", "feed", "urn", "trk", "secret"]) {
      expect(text).not.toContain(leak);
    }
  });

  it("reads the page's own location and document.referrer by default", () => {
    visit("/work");
    Object.defineProperty(document, "referrer", { value: "https://www.google.com/search?q=x", configurable: true });
    try {
      captureFirstTouch();
      expect(firstTouchContext()).toEqual({
        landing: "/work",
        referrer: { origin: "https://www.google.com", category: "search" },
      });
    } finally {
      Object.defineProperty(document, "referrer", { value: "", configurable: true });
    }
  });

  it("has no referrer for a direct visit", () => {
    captureFirstTouch({ referrer: "" });
    expect(firstTouchContext()).toEqual({ landing: "/" });
  });

  it.each(["/s/abc123", "/api/contact", "/made-up", "/thank-you/unknown", "/work/"])(
    "has no landing when the first page is %s, which is not on the allowlist",
    (pathname) => {
      visit(pathname);
      captureFirstTouch({ referrer: "https://www.google.com/" });
      const context = firstTouchContext();
      expect(context).toEqual({ referrer: { origin: "https://www.google.com", category: "search" } });
      expect(JSON.stringify(context)).not.toContain("abc123");
    },
  );

  it("drops a malformed referrer and keeps the landing", () => {
    captureFirstTouch({ referrer: "https://user:pass@intranet/secret?x=1" });
    expect(firstTouchContext()).toEqual({ landing: "/" });
  });

  it("stays the first page after in-site navigation", () => {
    visit("/start");
    captureFirstTouch({ referrer: "https://t.co/x" });
    visit("/contact");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    expect(firstTouchContext()).toEqual({
      landing: "/start",
      referrer: { origin: "https://t.co", category: "social" },
    });
  });

  it("is captured together with the tags, and the tags stay separate", () => {
    visit("/start?utm_source=google&gclid=SECRET");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    expect(firstTouchUtm()).toEqual({ utm_source: "google" });
    expect(JSON.stringify(firstTouchContext())).not.toContain("utm");
    expect(JSON.stringify(firstTouchContext())).not.toContain("SECRET");
  });

  it("is empty when the page was reached from another page of this site (a full page load)", () => {
    visit("/work");
    captureFirstTouch({ referrer: `${window.location.origin}/` });
    expect(firstTouchContext()).toEqual({});
  });

  it.each(["reload", "back_forward"])("is empty after a %s: the first touch is gone, not replaced", (navigationType) => {
    visit("/work");
    captureFirstTouch({ referrer: "https://www.google.com/", navigationType });
    expect(firstTouchContext()).toEqual({});
  });

  it("is lost on reload, like the tags", () => {
    visit("/start?utm_source=google");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    resetAttributionForTests(); // a reload starts a fresh JS context…
    setRecordablePaths(PATHS);
    visit("/contact");
    captureFirstTouch({ referrer: "https://www.google.com/", navigationType: "reload" }); // …and says so
    expect(firstTouchContext()).toEqual({});
    expect(firstTouchUtm()).toEqual({});
  });

  it("waits for the page allowlist rather than guessing the landing", () => {
    resetRecordablePathsForTests();
    visit("/start");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    expect(firstTouchContext()).toEqual({});
    setRecordablePaths(PATHS);
    captureFirstTouch({ referrer: "https://www.google.com/" });
    expect(firstTouchContext()).toEqual({
      landing: "/start",
      referrer: { origin: "https://www.google.com", category: "search" },
    });
  });

  it("hands out copies: a caller can't change what is remembered", () => {
    visit("/start");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    const first = firstTouchContext();
    first.landing = "/s/tampered";
    first.referrer!.origin = "https://evil.example.org";
    first.referrer!.category = "ai";
    (first as Record<string, unknown>).extra = "x";
    expect(firstTouchContext()).toEqual({
      landing: "/start",
      referrer: { origin: "https://www.google.com", category: "search" },
    });
    expect(firstTouchContext()).not.toBe(firstTouchContext());
    expect(firstTouchContext().referrer).not.toBe(firstTouchContext().referrer);
  });

  it("writes nothing to the device", () => {
    visit("/start?utm_source=google");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    firstTouchContext();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe("");
  });
});

describe("first-touch context and the privacy opt-out", () => {
  it("is never captured for a visitor who opted out on an earlier visit", () => {
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    visit("/start?utm_source=google");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    expect(firstTouchContext()).toEqual({});
    localStorage.clear(); // look behind the opt-out: nothing was held in memory
    visit("/contact");
    expect(firstTouchContext()).toEqual({});
    expect(firstTouchUtm()).toEqual({});
  });

  it("is empty the moment the visitor opts out", () => {
    visit("/start?utm_source=google");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    optOutOfTracking();
    expect(firstTouchContext()).toEqual({});
    expect(firstTouchUtm()).toEqual({});
  });

  it("is deleted from memory on opt-out, not just hidden, with no component mounted", () => {
    visit("/start?utm_source=google");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    optOutOfTracking();
    localStorage.clear();
    resetConsentForTests(); // look behind the opt-out
    visit("/contact");
    expect(firstTouchContext()).toEqual({});
    expect(firstTouchUtm()).toEqual({});
  });

  it.each([
    ["firstTouchContext", () => void firstTouchContext()],
    ["firstTouchUtm", () => void firstTouchUtm()],
    ["captureFirstTouch", () => captureFirstTouch()],
  ])("is deleted when %s sees an opt-out made in another tab", (_name, touch) => {
    visit("/start?utm_source=google");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied"); // the visitor opted out in a second tab
    touch();
    localStorage.clear(); // look behind the opt-out: it was deleted, not just hidden
    visit("/contact");
    expect(firstTouchContext()).toEqual({});
    expect(firstTouchUtm()).toEqual({});
  });

  it("is not captured again once cleared: a later page is not the landing", () => {
    visit("/start");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    clearFirstTouch();
    visit("/contact");
    captureFirstTouch({ referrer: "https://www.bing.com/" });
    expect(firstTouchContext()).toEqual({});
  });

  it("is empty when the opt-out can't be stored", () => {
    visit("/start");
    captureFirstTouch({ referrer: "https://www.google.com/" });
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    try {
      optOutOfTracking();
    } finally {
      Storage.prototype.setItem = original;
    }
    expect(firstTouchContext()).toEqual({});
  });
});
