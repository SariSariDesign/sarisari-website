import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { captureFirstTouch, resetAttributionForTests } from "@/lib/attribution";
import { OFFER_SLUGS } from "@/lib/booking";
import { indexableRoutes } from "@/lib/seo/routes";
import { PRIVACY_CHOICE_KEY, optOutOfTracking, resetConsentForTests } from "@/lib/tracking";
import {
  JOURNEY_KEY,
  JOURNEY_MAX_EVENTS,
  JOURNEY_VERSION,
  isTrackLabel,
  readJourney,
  recordClick,
  recordPage,
  refreshJourney,
  resetJourneyForTests,
  serializeJourney,
  setRecordablePaths,
  trackLabelOf,
} from "./journey";
import { RECORDABLE_PATHS, isRecordablePath } from "./journey-paths";
import { setRecordablePaths as setPathsDirectly } from "./recordable-paths";

const stored = () => JSON.parse(sessionStorage.getItem(JOURNEY_KEY) ?? "null");
const pages = () => readJourney().flatMap((e) => (e.t === "page" ? [e.p] : []));
const clicks = () => readJourney().flatMap((e) => (e.t === "click" ? [e.l] : []));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetConsentForTests();
  resetJourneyForTests();
  resetAttributionForTests();
  setRecordablePaths(RECORDABLE_PATHS); // what JourneyRecorder does on mount
  (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("before the recorder has said which pages may be recorded", () => {
  beforeEach(() => resetJourneyForTests());

  it("records and reads nothing", () => {
    recordPage("/");
    recordClick("hero_book_call");
    expect(readJourney()).toEqual([]);
    expect(serializeJourney()).toBeNull();
    expect(sessionStorage.getItem(JOURNEY_KEY)).toBeNull();
  });

  it("leaves a stored journey alone, to be picked up once it knows", () => {
    const raw = JSON.stringify({ v: 1, events: [{ t: "page", p: "/", at: 1 }] });
    sessionStorage.setItem(JOURNEY_KEY, raw);
    expect(readJourney()).toEqual([]);
    recordClick("hero_book_call");
    expect(sessionStorage.getItem(JOURNEY_KEY)).toBe(raw);
    setRecordablePaths(RECORDABLE_PATHS);
    expect(readJourney()).toEqual([{ t: "page", p: "/", at: 1 }]);
  });

  it("drops a page that leaves the allowlist, whichever component handed over the new list", () => {
    setRecordablePaths(["/", "/work"]);
    recordPage("/");
    recordPage("/work");
    setPathsDirectly(["/"]); // BookingAttribution hands the list to lib/recordable-paths itself
    expect(pages()).toEqual(["/"]);
    expect(serializeJourney()?.pages.map((page) => page.p)).toEqual(["/"]);
  });

  it("records only the pages it was given", () => {
    setRecordablePaths(["/", "/work"]);
    recordPage("/");
    recordPage("/contact");
    recordPage("/work");
    expect(pages()).toEqual(["/", "/work"]);
  });
});

describe("refreshJourney (a page restored from the back/forward cache)", () => {
  it("re-reads storage instead of overwriting it with this page's older copy", () => {
    recordPage("/");
    // Another document in this tab recorded more, then the visitor pressed Back.
    sessionStorage.setItem(
      JOURNEY_KEY,
      JSON.stringify({
        v: 1,
        events: [
          { t: "page", p: "/", at: 1 },
          { t: "page", p: "/start", at: 2 },
        ],
      }),
    );
    refreshJourney();
    recordPage("/work");
    expect(pages()).toEqual(["/", "/start", "/work"]);
  });
});

describe("isRecordablePath", () => {
  it("allows every indexable page", () => {
    expect(indexableRoutes.length).toBeGreaterThan(5);
    for (const route of indexableRoutes) expect(isRecordablePath(route.path), route.path).toBe(true);
  });

  it.each(["/start", "/intro", ...OFFER_SLUGS.map((slug) => `/thank-you/${slug}`)])("allows %s", (path) => {
    expect(isRecordablePath(path)).toBe(true);
  });

  it.each([
    "/s/abc123",
    "/s",
    "/api/x",
    "/api/scorecard-request",
    "/thank-you/unknown",
    "/thank-you",
    "/nope",
    "/work/not-a-study",
    "/work?x=1",
    "/work#top",
    "/work/",
    "work",
    "https://www.sarisari.design/work",
    "",
    "toString",
    "__proto__",
  ])("refuses %s", (path) => {
    expect(isRecordablePath(path)).toBe(false);
  });

  it.each([null, undefined, 3, {}])("refuses %j", (path) => {
    expect(isRecordablePath(path)).toBe(false);
  });
});

describe("recording pages", () => {
  it("stores route transitions in order, as versioned events with a timestamp", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
    recordPage("/");
    vi.setSystemTime(2_000);
    recordPage("/work");
    vi.setSystemTime(3_000);
    recordPage("/contact");
    expect(JOURNEY_VERSION).toBe(1);
    expect(stored()).toEqual({
      v: 1,
      events: [
        { t: "page", p: "/", at: 1_000 },
        { t: "page", p: "/work", at: 2_000 },
        { t: "page", p: "/contact", at: 3_000 },
      ],
    });
    expect(readJourney()).toEqual(stored().events);
  });

  it("leaves out report pages, API routes and unknown paths", () => {
    recordPage("/");
    recordPage("/s/abc123");
    recordPage("/api/x");
    recordPage("/made-up");
    recordPage("/work");
    expect(pages()).toEqual(["/", "/work"]);
    expect(sessionStorage.getItem(JOURNEY_KEY)).not.toContain("abc123");
  });

  it("stores the path only: a query string or hash is refused, never trimmed and kept", () => {
    recordPage("/contact?email=a%40b.com");
    recordPage("/work#secret");
    expect(readJourney()).toEqual([]);
    expect(sessionStorage.getItem(JOURNEY_KEY)).toBeNull();
  });

  it("keeps the last 25 events", () => {
    expect(JOURNEY_MAX_EVENTS).toBe(25);
    recordPage("/");
    for (let i = 0; i < 30; i++) recordPage(i % 2 ? "/work" : "/contact");
    expect(readJourney()).toHaveLength(25);
    expect(pages()).not.toContain("/");
    expect(pages().at(-1)).toBe("/work");
    expect(stored().events).toHaveLength(25);
  });

  it("picks the journey back up after a reload", () => {
    recordPage("/");
    resetJourneyForTests(); // a reload starts a fresh JS context; sessionStorage remains
    setRecordablePaths(RECORDABLE_PATHS);
    recordPage("/work");
    expect(pages()).toEqual(["/", "/work"]);
  });
});

describe("recording clicks", () => {
  it("stores the label, in order with the pages", () => {
    recordPage("/");
    recordClick("hero_book_call");
    recordPage("/work");
    expect(readJourney().map((e) => (e.t === "page" ? e.p : e.l))).toEqual(["/", "hero_book_call", "/work"]);
  });

  it.each(["Hero_Book", "hero book", "hero-book", "", "x".repeat(65), "a@b.com", "héro"])(
    "refuses the label %j",
    (label) => {
      expect(isTrackLabel(label)).toBe(false);
      recordClick(label);
      expect(readJourney()).toEqual([]);
    },
  );

  it("never records the privacy-choices click itself", () => {
    recordClick("footer_privacy_choices");
    expect(readJourney()).toEqual([]);
  });

  it("reads the label from the tracked ancestor of a nested icon", () => {
    document.body.innerHTML =
      '<a data-track="nav_book_call" href="#"><span>Book <svg><path id="icon"></path></svg></span></a><p id="plain">x</p>';
    expect(trackLabelOf(document.getElementById("icon"))).toBe("nav_book_call");
    expect(trackLabelOf(document.querySelector("a")!.firstChild!.firstChild)).toBe("nav_book_call"); // a text node
    expect(trackLabelOf(document.getElementById("plain"))).toBeUndefined();
    expect(trackLabelOf(null)).toBeUndefined();
    expect(trackLabelOf(window)).toBeUndefined();
    document.body.innerHTML = "";
  });
});

describe("opt-out", () => {
  it("records nothing for a visitor who opted out on an earlier visit", () => {
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    recordPage("/");
    recordClick("hero_book_call");
    expect(sessionStorage.getItem(JOURNEY_KEY)).toBeNull();
    expect(readJourney()).toEqual([]);
    expect(serializeJourney()).toBeNull();
  });

  it("mid-session: clears what was stored and stops recording", () => {
    recordPage("/");
    recordClick("hero_book_call");
    expect(sessionStorage.getItem(JOURNEY_KEY)).not.toBeNull();

    optOutOfTracking();
    expect(sessionStorage.getItem(JOURNEY_KEY)).toBeNull();
    expect(readJourney()).toEqual([]);
    expect(serializeJourney()).toBeNull();

    recordPage("/work");
    recordClick("nav_book_call");
    expect(sessionStorage.getItem(JOURNEY_KEY)).toBeNull();
    expect(readJourney()).toEqual([]);
  });

  it("removes a journey left in storage as soon as it sees the opt-out", () => {
    sessionStorage.setItem(JOURNEY_KEY, JSON.stringify({ v: 1, events: [{ t: "page", p: "/", at: 1 }] }));
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    expect(readJourney()).toEqual([]);
    expect(sessionStorage.getItem(JOURNEY_KEY)).toBeNull();
  });

  it("holds nothing in memory after the opt-out", () => {
    recordPage("/");
    optOutOfTracking();
    localStorage.clear();
    resetConsentForTests(); // look behind the opt-out
    expect(readJourney()).toEqual([]);
  });

  it("clears memory even when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    recordPage("/");
    expect(() => optOutOfTracking()).not.toThrow();
    expect(readJourney()).toEqual([]);
    recordPage("/work");
    expect(readJourney()).toEqual([]);
  });
});

describe("storage trouble", () => {
  it("blocked storage: keeps the journey in memory and never throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(() => {
      recordPage("/");
      recordClick("hero_book_call");
      recordPage("/work");
    }).not.toThrow();
    expect(pages()).toEqual(["/", "/work"]);
    expect(serializeJourney()).toMatchObject({ v: 1, clicks: { hero_book_call: 1 } });
  });

  it("full storage: keeps the journey in memory and never throws", () => {
    recordPage("/");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(() => recordPage("/work")).not.toThrow();
    expect(pages()).toEqual(["/", "/work"]);
  });

  it.each([
    ["invalid JSON", "{not json"],
    ["a wrong version", JSON.stringify({ v: 2, events: [{ t: "page", p: "/", at: 1 }] })],
    ["no version", JSON.stringify({ events: [{ t: "page", p: "/", at: 1 }] })],
    ["a non-object", JSON.stringify("hello")],
    ["null", "null"],
    ["an array", JSON.stringify([{ t: "page", p: "/", at: 1 }])],
    ["events that aren't a list", JSON.stringify({ v: 1, events: { 0: { t: "page", p: "/", at: 1 } } })],
  ])("corrupt storage (%s): starts empty and never throws", (_name, raw) => {
    sessionStorage.setItem(JOURNEY_KEY, raw);
    expect(readJourney()).toEqual([]);
    recordPage("/work");
    expect(stored()).toMatchObject({ v: 1, events: [{ t: "page", p: "/work" }] });
  });

  it("drops stored events it would not have recorded itself", () => {
    sessionStorage.setItem(
      JOURNEY_KEY,
      JSON.stringify({
        v: 1,
        events: [
          { t: "page", p: "/", at: 1 },
          { t: "page", p: "/s/abc123", at: 2 },
          { t: "page", p: "/work", at: "3" },
          { t: "click", l: "footer_privacy_choices", at: 4 },
          { t: "click", l: "Bad Label", at: 5 },
          { t: "click", l: "hero_book_call", at: 6, text: "Book a call" },
          { t: "other", at: 7 },
          null,
          "x",
        ],
      }),
    );
    expect(readJourney()).toEqual([
      { t: "page", p: "/", at: 1 },
      { t: "click", l: "hero_book_call", at: 6 },
    ]);
  });

  it("keeps only the last 25 of an over-long stored list", () => {
    const events = Array.from({ length: 40 }, (_, i) => ({ t: "page", p: i < 15 ? "/" : "/work", at: i }));
    sessionStorage.setItem(JOURNEY_KEY, JSON.stringify({ v: 1, events }));
    expect(pages()).toEqual(Array(25).fill("/work"));
  });
});

describe("serializeJourney", () => {
  it("is null when nothing was recorded", () => {
    expect(serializeJourney()).toBeNull();
  });

  it("lists pages in order and counts clicks per label", () => {
    vi.useFakeTimers();
    vi.setSystemTime(10);
    recordPage("/");
    recordClick("hero_book_call");
    recordClick("nav_work");
    vi.setSystemTime(20);
    recordPage("/work");
    recordClick("hero_book_call");
    recordClick("constructor"); // a label that is also an Object.prototype name
    expect(serializeJourney()).toEqual({
      v: 1,
      pages: [
        { p: "/", at: 10 },
        { p: "/work", at: 20 },
      ],
      clicks: { hero_book_call: 2, nav_work: 1, constructor: 1 },
    });
    expect(clicks()).toHaveLength(4);
  });

  it("is null once the visitor opts out, even with a journey still in storage", () => {
    recordPage("/");
    const raw = sessionStorage.getItem(JOURNEY_KEY)!;
    optOutOfTracking();
    sessionStorage.setItem(JOURNEY_KEY, raw); // e.g. written back by another script
    expect(serializeJourney()).toBeNull();
  });
});

describe("first-touch context in the journey", () => {
  const land = (path: string, referrer: string) => {
    window.history.replaceState(null, "", path);
    captureFirstTouch({ referrer });
  };
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("is sent with the journey: landing pathname and referrer origin and category only", () => {
    land("/start?utm_source=linkedin&email=a%40b.com", "https://www.linkedin.com/feed/update/1?trk=secret");
    recordPage("/start");
    recordPage("/work");
    const payload = serializeJourney()!;
    expect(payload.first).toEqual({
      landing: "/start",
      referrer: { origin: "https://www.linkedin.com", category: "social" },
    });
    expect(payload.pages.map((page) => page.p)).toEqual(["/start", "/work"]);
    const text = JSON.stringify(payload);
    for (const leak of ["utm_source", "email", "a%40b.com", "feed", "trk", "secret"]) expect(text).not.toContain(leak);
  });

  it("is left out when there is none", () => {
    recordPage("/");
    expect(serializeJourney()).toEqual({ v: 1, pages: [{ p: "/", at: expect.any(Number) }], clicks: {} });
    expect("first" in serializeJourney()!).toBe(false);
  });

  it("is sent even when no page or click was recorded yet", () => {
    land("/contact", "https://www.google.com/search?q=x");
    expect(serializeJourney()).toEqual({
      v: 1,
      pages: [],
      clicks: {},
      first: { landing: "/contact", referrer: { origin: "https://www.google.com", category: "search" } },
    });
  });

  it("is never written to sessionStorage with the events", () => {
    land("/start", "https://www.linkedin.com/feed");
    recordPage("/start");
    recordClick("hero_book_call");
    recordPage("/work");
    serializeJourney();
    expect(Object.keys(stored()).sort()).toEqual(["events", "v"]);
    for (const event of stored().events) expect(Object.keys(event).sort()).toEqual(event.t === "page" ? ["at", "p", "t"] : ["at", "l", "t"]);
    const everything = JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage }) + document.cookie;
    for (const leak of ["linkedin", "referrer", "landing", "first", "social"]) expect(everything).not.toContain(leak);
    expect(sessionStorage.length).toBe(1); // the events buffer, nothing else
    expect(localStorage.length).toBe(0);
  });

  it("is not read back from sessionStorage: a stored context is ignored", () => {
    sessionStorage.setItem(
      JOURNEY_KEY,
      JSON.stringify({
        v: 1,
        events: [{ t: "page", p: "/", at: 1 }],
        first: { landing: "/s/abc123", referrer: { origin: "https://evil.example.org", category: "ai" } },
      }),
    );
    expect(serializeJourney()).toEqual({ v: 1, pages: [{ p: "/", at: 1 }], clicks: {} });
    recordPage("/work");
    expect(Object.keys(stored()).sort()).toEqual(["events", "v"]);
    expect(sessionStorage.getItem(JOURNEY_KEY)).not.toContain("abc123");
  });

  it("does not survive a reload, while the stored events do", () => {
    land("/start", "https://www.linkedin.com/feed");
    recordPage("/start");
    resetJourneyForTests(); // a reload starts a fresh JS context; sessionStorage remains
    resetAttributionForTests();
    setRecordablePaths(RECORDABLE_PATHS);
    captureFirstTouch({ referrer: "https://www.linkedin.com/feed", navigationType: "reload" });
    expect(serializeJourney()).toEqual({ v: 1, pages: [{ p: "/start", at: expect.any(Number) }], clicks: {} });
  });

  it("goes with everything else the moment the visitor opts out", () => {
    land("/start", "https://www.linkedin.com/feed");
    recordPage("/start");
    expect(serializeJourney()?.first).toBeDefined();
    optOutOfTracking();
    expect(serializeJourney()).toBeNull();
    localStorage.clear();
    resetConsentForTests(); // look behind the opt-out: nothing is left to serialize
    expect(serializeJourney()).toBeNull();
  });

  it("hands out a copy: changing the payload doesn't change what is remembered", () => {
    land("/start", "https://www.linkedin.com/feed");
    const payload = serializeJourney()!;
    payload.first!.landing = "/s/tampered";
    payload.first!.referrer!.origin = "https://evil.example.org";
    expect(serializeJourney()!.first).toEqual({
      landing: "/start",
      referrer: { origin: "https://www.linkedin.com", category: "social" },
    });
  });
});
