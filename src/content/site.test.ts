import { describe, expect, it } from "vitest";
import { lendzi } from "./case-studies/lendzi";
import {
  AUDIT_BOOKING_URL,
  BOOKING_URL,
  DESIGN_PARTNER_BOOKING_URL,
  DESIGN_PLUS_BOOKING_URL,
  DIAGNOSTIC_BOOKING_URL,
  contact,
  diagnostic,
  faq,
  footerCta,
  hero,
  homePricing,
  nav,
  pricing,
  retainers,
  servicesPage,
} from "./site";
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
    expect(nav.cta.href).toBe("/intro");
  });
});

/** Every `href` anywhere inside a piece of content. */
function hrefs(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(hrefs);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, v]) => (key === "href" && typeof v === "string" ? [v] : hrefs(v)));
}

describe("general 'book a call' buttons go to the on-site /intro page", () => {
  it.each([
    ["nav", nav],
    ["hero.ctas", hero.ctas],
    ["footerCta", footerCta],
    ["pricing", pricing],
    ["faq", faq],
    ["servicesPage", servicesPage],
    ["retainers", retainers],
  ] as const)("%s no longer links straight to the 30-minute Calendly page", (_name, content) => {
    expect(hrefs(content)).not.toContain(BOOKING_URL);
  });

  it("points each of them at /intro", () => {
    expect(nav.cta.href).toBe("/intro");
    expect(hero.ctas[0].href).toBe("/intro");
    expect(footerCta.cta.href).toBe("/intro");
    expect(pricing.retainer.cta.href).toBe("/intro");
    expect(pricing.offers.find((o) => o.name === "Build")?.cta.href).toBe("/intro");
    expect(faq.cta.href).toBe("/intro");
    expect(retainers.tiers.map((t) => t.cta.href)).toEqual(["/intro"]);
    expect(lendzi.page?.cta?.primary.href).toBe("/intro");
  });

  it("keeps each offer card on its own Calendly link", () => {
    expect(homePricing.scale.cta.href).toBe(DESIGN_PLUS_BOOKING_URL);
    expect(homePricing.offers.map((o) => o.cta.href)).toEqual([
      AUDIT_BOOKING_URL,
      DIAGNOSTIC_BOOKING_URL,
      DESIGN_PARTNER_BOOKING_URL,
    ]);
  });

  it("leaves the /start ads page on its direct Calendly links", () => {
    expect(BOOKING_URL).toBe("https://calendly.com/sarisari/30min");
    expect(squeeze.cta.href).toBe(BOOKING_URL);
    expect(squeeze.hero.cta.href).toBe(BOOKING_URL);
    expect(squeeze.pricing.offers.map((o) => o.cta.href)).toEqual([
      AUDIT_BOOKING_URL,
      DIAGNOSTIC_BOOKING_URL,
      DESIGN_PLUS_BOOKING_URL,
      DESIGN_PARTNER_BOOKING_URL,
    ]);
    expect(hrefs(squeeze)).not.toContain("/intro");
  });

  it("keeps the /contact embed on Calendly until its own rewrite", () => {
    expect(contact.bookingEmbed).toBe(`${BOOKING_URL}?hide_gdpr_banner=1`);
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

  it("offers one Design Partner retainer, from $8,000/mo", () => {
    expect(retainers.tiers.map((t) => t.name)).toEqual(["Design Partner"]);
    expect(retainers.tiers[0].price).toBe("From $8,000");
  });

  it("shows Audit and Diagnostic but not Build", () => {
    expect(diagnostic.tiers.map((t) => t.name)).toEqual(["Audit", "Diagnostic"]);
  });

  it("shows the approved Diagnostic and Retainers overview prices", () => {
    expect(servicesPage.offers.map(({ name, price }) => [name, price])).toEqual([
      ["Design Partner", "From $8,000/mo"],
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

  it("keeps the Design Partner at from $8,000 a month, priced per proposal", () => {
    expect(retainers.tiers.map(({ name, price, period }) => [name, price, period])).toEqual([
      ["Design Partner", "From $8,000", "/ month"],
    ]);
    expect(retainers.tiers[0].description).toMatch(/^Priced per proposal\./);
  });

  it("shows the Design Partner from $8,000/mo on the homepage and /start", () => {
    expect(homePricing.offers.find((o) => o.id === "offer-design-partner")?.price).toBe("From $8,000/mo");
    expect(squeeze.pricing.offers.find((o) => o.id === "offer-design-partner")?.price).toBe("From $8,000/mo");
  });
});
