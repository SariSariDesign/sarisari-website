import { describe, expect, it } from "vitest";
import { BOOKING_URL, diagnostic, faq, nav, pricing, retainers, servicesPage } from "./site";
import { squeeze } from "./squeeze";

describe("nav", () => {
  it("follows the sitemap order", () => {
    expect(nav.links.map((l) => [l.label, l.href])).toEqual([
      ["Services", "/#services"],
      ["Work", "/#work"],
      ["Pricing", "/#pricing"],
      ["About", "/#about"],
      ["FAQ", "/#faq"],
    ]);
    expect(nav.cta.href).toBe(BOOKING_URL);
  });
});

describe("services content", () => {
  it("links the homepage pricing section to the retainer comparison", () => {
    expect(pricing.compare.href).toBe("/services/retainers");
  });

  it("pulls its FAQ subset from the main FAQ", () => {
    const qs = faq.items.map((f) => f.q);
    for (const item of servicesPage.faqItems()) expect(qs).toContain(item.label);
    expect(servicesPage.faqItems().length).toBeGreaterThan(0);
    expect(servicesPage.faqItems().length).toBe(servicesPage.faqQuestions.length);
  });

  it("offers Grow and Scale retainers, Scale at the current price", () => {
    expect(retainers.tiers.map((t) => t.name)).toEqual(["Grow", "Scale"]);
    expect(retainers.tiers[1].price).toBe("$16,000");
  });

  it("shows Audit and Diagnostic but not Build", () => {
    expect(diagnostic.tiers.map((t) => t.name)).toEqual(["Audit", "Diagnostic"]);
  });

  it("shows the approved Diagnostic and Retainers overview prices", () => {
    expect(servicesPage.offers.map(({ name, price }) => [name, price])).toEqual([
      ["Retainers", "From $8,000/mo"],
      ["Activation Diagnostic", "$6,000"],
    ]);
  });

  it("keeps Audit and Diagnostic prices consistent across pricing content", () => {
    for (const offers of [pricing.offers, diagnostic.tiers]) {
      expect(offers.filter(({ name }) => ["Audit", "Diagnostic"].includes(name))
        .map(({ name, price }) => [name, price])).toEqual([
        ["Audit", "$1,500"],
        ["Diagnostic", "$6,000"],
      ]);
    }
    expect(squeeze.pricing.offers.slice(0, 2).map(({ name, price }) => [name, price])).toEqual([
      ["The Audit", "$1,500"],
      ["The Diagnostic", "$6,000"],
    ]);
  });

  it("keeps Grow and Scale at their approved monthly prices", () => {
    expect(retainers.tiers.map(({ name, price, period }) => [name, price, period])).toEqual([
      ["Grow", "$8,000", "/ month"],
      ["Scale", "$16,000", "/ month"],
    ]);
  });

  it("keeps all three founder-approved Grow features", () => {
    expect(retainers.tiers[0].features.map(({ title }) => title)).toEqual([
      "20 hours of design expertise a month, available for all your needs.",
      "Weekly design and strategy calls.",
      "Spans web design, product design, brand and marketing support.",
    ]);
  });
});
