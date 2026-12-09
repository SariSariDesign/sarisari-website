import { describe, expect, it } from "vitest";
import { thankYou } from "@/content/site";
import { BOOKING_OFFERS, OFFER_SLUGS, isOfferSlug, offerForCalendlyUrl, resolveOffer } from "./booking";

describe("booking offers", () => {
  it("lists the five offers, the same ones the thank-you pages know", () => {
    expect([...OFFER_SLUGS]).toEqual(["call", "the-audit", "the-diagnostic", "design-plus", "the-design-partner"]);
    expect(Object.keys(BOOKING_OFFERS).sort()).toEqual(Object.keys(thankYou.offers).sort());
  });

  it.each(OFFER_SLUGS)("%s books on the thank-you page's Calendly link and returns to its thank-you page", (slug) => {
    expect(BOOKING_OFFERS[slug].calendlyUrl).toBe(thankYou.offers[slug].calendly);
    expect(BOOKING_OFFERS[slug].thankYouPath).toBe(`/thank-you/${slug}`);
  });

  it("keeps today's tracking labels", () => {
    expect(OFFER_SLUGS.map((slug) => BOOKING_OFFERS[slug].trackTarget)).toEqual([
      "book_call",
      "book_audit",
      "book_diagnostic",
      "book_design_plus",
      "book_design_partner",
    ]);
  });

  it("keeps the Diagnostic's Calendly link exactly as it is", () => {
    expect(BOOKING_OFFERS["the-diagnostic"].calendlyUrl).toBe(
      "https://calendly.com/sarisari/sari-sari-activation-sprint-intro-call",
    );
  });
});

describe("isOfferSlug", () => {
  it.each(OFFER_SLUGS)("accepts %s", (slug) => expect(isOfferSlug(slug)).toBe(true));

  it.each(["", "audit", "CALL", "the-audit ", "toString", "__proto__", null, undefined, 3, {}, ["call"]])(
    "rejects %j",
    (value) => expect(isOfferSlug(value)).toBe(false),
  );
});

describe("resolveOffer", () => {
  it("returns a valid slug as it is", () => {
    expect(resolveOffer("design-plus")).toBe("design-plus");
  });

  it.each([undefined, null, "", "nope", "constructor", 7])("falls back to the intro call for %j", (value) => {
    expect(resolveOffer(value)).toBe("call");
  });
});

describe("offerForCalendlyUrl", () => {
  it.each(OFFER_SLUGS)("finds %s from its Calendly link", (slug) => {
    expect(offerForCalendlyUrl(BOOKING_OFFERS[slug].calendlyUrl)).toBe(slug);
  });

  it("ignores a query string, hash or trailing slash on the link", () => {
    expect(offerForCalendlyUrl("https://calendly.com/sarisari/the-audit?utm_source=google")).toBe("the-audit");
    expect(offerForCalendlyUrl("https://calendly.com/sarisari/30min/#x")).toBe("call");
  });

  it.each([
    "https://calendly.com/sarisari/unknown",
    "https://calendly.com.example.io/sarisari/30min",
    "http://calendly.com/sarisari/30min",
    "/intro",
    "/",
    "",
  ])("returns nothing for %s", (href) => {
    expect(offerForCalendlyUrl(href)).toBeUndefined();
  });
});
