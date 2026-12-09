import { beforeEach, describe, expect, it } from "vitest";
import { PRIVACY_CHOICE_KEY, optOutOfTracking, resetConsentForTests } from "@/lib/tracking";
import {
  UTM_KEYS,
  UTM_MAX_LENGTH,
  attributedBookingUrl,
  captureFirstTouch,
  clearFirstTouch,
  firstTouchUtm,
  isBookingUrl,
  readUtm,
  resetAttributionForTests,
  withUtm,
} from "./attribution";

const CALL = "https://calendly.com/sarisari/30min";
const visit = (path: string) => window.history.replaceState(null, "", path);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetConsentForTests();
  resetAttributionForTests();
  (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  visit("/");
});

describe("readUtm", () => {
  it("allows exactly the five tags Calendly stores", () => {
    expect([...UTM_KEYS]).toEqual(["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]);
  });

  it("keeps the five tags and nothing else", () => {
    expect(
      readUtm(
        "?utm_source=linkedin&utm_medium=social&utm_campaign=launch&utm_content=post_1&utm_term=ux&fbclid=abc&ref=x&utm_id=9&email=a%40b.com",
      ),
    ).toEqual({
      utm_source: "linkedin",
      utm_medium: "social",
      utm_campaign: "launch",
      utm_content: "post_1",
      utm_term: "ux",
    });
  });

  it("returns nothing for an untagged URL", () => {
    expect(readUtm("")).toEqual({});
    expect(readUtm("?annotate=1")).toEqual({});
  });

  it("trims values, drops empty ones and cuts them to 255 characters", () => {
    expect(UTM_MAX_LENGTH).toBe(255);
    const long = "x".repeat(UTM_MAX_LENGTH + 40);
    const utm = readUtm(`?utm_source=%20google%20&utm_medium=&utm_content=%20%20&utm_campaign=${long}`);
    expect(utm).toEqual({ utm_source: "google", utm_campaign: "x".repeat(UTM_MAX_LENGTH) });
  });

  it.each(["gclid", "gbraid", "wbraid"])("labels a %s-only visit google / cpc, without the click ID", (key) => {
    const utm = readUtm(`?${key}=Cj0KCQiA-test`);
    expect(utm).toEqual({ utm_source: "google", utm_medium: "cpc" });
    expect(JSON.stringify(utm)).not.toContain("Cj0KCQiA");
  });

  it("keeps the campaign tags an ad sends alongside its click ID", () => {
    expect(readUtm("?gclid=abc&utm_campaign=12345&utm_term=ux+agency")).toEqual({
      utm_source: "google",
      utm_medium: "cpc",
      utm_campaign: "12345",
      utm_term: "ux agency",
    });
  });

  it("keeps a medium the URL states when it fills in the Google source", () => {
    expect(readUtm("?gbraid=abc&utm_medium=paid_social")).toEqual({ utm_source: "google", utm_medium: "paid_social" });
  });

  it("never replaces a source the URL states", () => {
    expect(readUtm("?gclid=abc&utm_source=newsletter")).toEqual({ utm_source: "newsletter" });
  });
});

describe("isBookingUrl", () => {
  it("accepts Calendly links", () => {
    expect(isBookingUrl(CALL)).toBe(true);
    expect(isBookingUrl("https://calendly.com/sarisari/the-audit?hide_gdpr_banner=1")).toBe(true);
  });

  it.each([
    "http://calendly.com/sarisari/30min",
    "https://calendly.com.example.io/sarisari/30min",
    "https://notcalendly.com/sarisari/30min",
    "https://www.calendly.com/sarisari/30min",
    "https://activation-diagnostic.sarisari.design/",
    "/contact",
    "/intro?offer=call",
    "mailto:hello@sarisari.design",
    "",
  ])("rejects %s", (href) => {
    expect(isBookingUrl(href)).toBe(false);
  });
});

describe("withUtm", () => {
  const utm = { utm_source: "google", utm_medium: "cpc", utm_campaign: "Spring Sale & more" };

  it("adds the tags to a Calendly link", () => {
    const url = new URL(withUtm(CALL, utm));
    expect(url.origin + url.pathname).toBe(CALL);
    expect(Object.fromEntries(url.searchParams)).toEqual(utm);
  });

  it("keeps what is already on the link", () => {
    const url = new URL(withUtm(`${CALL}?hide_gdpr_banner=1`, utm));
    expect(url.searchParams.get("hide_gdpr_banner")).toBe("1");
    expect(url.searchParams.get("utm_source")).toBe("google");
  });

  it("does not overwrite a tag set on the link itself", () => {
    const url = new URL(withUtm(`${CALL}?utm_source=email_signature`, utm));
    expect(url.searchParams.getAll("utm_source")).toEqual(["email_signature"]);
    expect(url.searchParams.get("utm_medium")).toBe("cpc");
  });

  it("returns the link untouched when there is nothing to add", () => {
    expect(withUtm(CALL, {})).toBe(CALL);
    expect(withUtm(`${CALL}?utm_source=a`, { utm_source: "b" })).toBe(`${CALL}?utm_source=a`);
  });

  it("adds only the five tags, whatever else the object carries", () => {
    const sneaky = { utm_source: "google", gclid: "abc", email: "a@b.com" } as Record<string, string>;
    expect(withUtm(CALL, sneaky)).toBe(`${CALL}?utm_source=google`);
  });

  it("leaves other links alone", () => {
    expect(withUtm("https://activation-diagnostic.sarisari.design/", utm)).toBe(
      "https://activation-diagnostic.sarisari.design/",
    );
    expect(withUtm("http://calendly.com/sarisari/30min", utm)).toBe("http://calendly.com/sarisari/30min");
    expect(withUtm("/scorecard-preview", utm)).toBe("/scorecard-preview");
  });
});

describe("first touch", () => {
  it("is the tags on the landing URL", () => {
    visit("/start?utm_source=linkedin&utm_medium=social&gclid=abc");
    expect(firstTouchUtm()).toEqual({ utm_source: "linkedin", utm_medium: "social" });
  });

  it("survives in-site navigation", () => {
    visit("/start?utm_source=linkedin&utm_medium=social");
    captureFirstTouch();
    visit("/contact");
    expect(firstTouchUtm()).toEqual({ utm_source: "linkedin", utm_medium: "social" });
  });

  it("stays the first set when a later URL has different tags", () => {
    visit("/?utm_source=first");
    captureFirstTouch();
    visit("/contact?utm_source=second&utm_medium=email");
    expect(firstTouchUtm()).toEqual({ utm_source: "first" });
  });

  it("is the first non-empty set: tags that arrive after an untagged page count", () => {
    captureFirstTouch();
    visit("/start?utm_source=later");
    expect(firstTouchUtm()).toEqual({ utm_source: "later" });
  });

  it("is lost on reload", () => {
    visit("/start?utm_source=google");
    captureFirstTouch();
    resetAttributionForTests(); // a reload starts a fresh JS context
    visit("/contact");
    expect(firstTouchUtm()).toEqual({});
  });

  it("is empty for a visitor who opted out", () => {
    visit("/start?utm_source=google");
    captureFirstTouch();
    optOutOfTracking();
    expect(firstTouchUtm()).toEqual({});
  });

  it("is never captured for a visitor who already opted out", () => {
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    visit("/start?utm_source=google");
    captureFirstTouch();
    localStorage.clear(); // look behind the opt-out: nothing was held in memory
    visit("/contact");
    expect(firstTouchUtm()).toEqual({});
  });

  it("is forgotten when cleared", () => {
    visit("/start?utm_source=google");
    captureFirstTouch();
    clearFirstTouch();
    visit("/contact");
    expect(firstTouchUtm()).toEqual({});
  });

  it("can't be changed by the caller", () => {
    visit("/start?utm_source=google");
    firstTouchUtm().utm_source = "tampered";
    expect(firstTouchUtm()).toEqual({ utm_source: "google" });
  });

  it("writes nothing to the device", () => {
    visit("/start?utm_source=google&utm_medium=cpc&gclid=abc");
    captureFirstTouch();
    attributedBookingUrl(CALL);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe("");
  });
});

describe("attributedBookingUrl", () => {
  it("adds the visitor's tags and never the click ID", () => {
    visit("/start?utm_source=google&utm_medium=cpc&gclid=abc&fbclid=def");
    expect(attributedBookingUrl(CALL)).toBe(`${CALL}?utm_source=google&utm_medium=cpc`);
  });

  it.each(["gclid", "gbraid", "wbraid"])("never forwards %s", (key) => {
    visit(`/start?${key}=SECRET123&utm_campaign=c1`);
    const url = attributedBookingUrl(CALL);
    expect(url).toBe(`${CALL}?utm_source=google&utm_medium=cpc&utm_campaign=c1`);
    expect(url).not.toContain("SECRET123");
  });

  it("gives an untagged visitor exactly today's link", () => {
    expect(attributedBookingUrl(CALL)).toBe(CALL);
  });

  it("gives a visitor who opted out on an earlier visit the plain link", () => {
    visit("/start?utm_source=google&utm_medium=cpc");
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    expect(attributedBookingUrl(CALL)).toBe(CALL);
  });

  it("gives a visitor who opts out mid-session the plain link from then on", () => {
    visit("/start?utm_source=google");
    expect(attributedBookingUrl(CALL)).toBe(`${CALL}?utm_source=google`);
    optOutOfTracking();
    expect(attributedBookingUrl(CALL)).toBe(CALL);
  });

  it("leaves non-Calendly links alone", () => {
    visit("/start?utm_source=google");
    expect(attributedBookingUrl("/intro?offer=call")).toBe("/intro?offer=call");
    expect(attributedBookingUrl("https://activation-diagnostic.sarisari.design/")).toBe(
      "https://activation-diagnostic.sarisari.design/",
    );
  });
});
