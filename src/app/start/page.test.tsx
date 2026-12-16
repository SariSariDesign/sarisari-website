import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BOOKING_URL, DIAGNOSTIC_BOOKING_URL, footerCta } from "@/content/site";
import { squeeze } from "@/content/squeeze";
import StartPage from "./page";

const doc = () => new DOMParser().parseFromString(renderToStaticMarkup(<StartPage />), "text/html");
const link = (d: Document, label: string) => d.querySelector(`a[data-track="${label}"]`);

/** /start is a paid-ads landing page: every booking link on it goes straight to Calendly, in a new tab. */
describe("/start keeps its direct Calendly links", () => {
  it("the closing band books the 30-minute call directly, with the site-wide band's copy and label", () => {
    const d = doc();
    const band = link(d, "footer_cta_book_call");
    expect(band?.getAttribute("href")).toBe(BOOKING_URL);
    expect(band?.getAttribute("target")).toBe("_blank");
    expect(band?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(band?.textContent).toBe(footerCta.cta.label);
    expect(d.querySelector("#cta-h")?.textContent).toBe(footerCta.headline);
    expect(d.body.textContent).toContain(footerCta.subhead);
    const scorecard = link(d, "footer_cta_scorecard");
    expect(scorecard?.getAttribute("href")).toBe(footerCta.secondary.href);
  });

  it.each([
    ["start_header_book_call", squeeze.cta.href],
    ["start_hero_book_call", squeeze.hero.cta.href],
    ["start_faq_book_call", squeeze.cta.href],
  ])("%s goes to %s in a new tab", (label, href) => {
    const a = link(doc(), label);
    expect(a?.getAttribute("href")).toBe(href);
    expect(a?.getAttribute("target")).toBe("_blank");
  });

  it("each offer card books its own calendar in a new tab", () => {
    const d = doc();
    const cards = [...d.querySelectorAll("a[data-track^='start_pricing_']")];
    expect(cards.map((a) => a.getAttribute("href"))).toEqual(squeeze.pricing.offers.map((o) => o.cta.href));
    for (const a of cards) expect(a.getAttribute("target")).toBe("_blank");
  });

  it("has no /intro booking link anywhere", () => {
    const d = doc();
    expect(d.querySelectorAll('a[href^="/intro"]')).toHaveLength(0);
    expect(d.querySelectorAll("nav")).toHaveLength(0);
  });

  it("uses the general and Diagnostic Calendly links the page always had", () => {
    expect(BOOKING_URL).toBe("https://calendly.com/sarisari/30min");
    expect(squeeze.cta.href).toBe(BOOKING_URL);
    expect(DIAGNOSTIC_BOOKING_URL).toBe(squeeze.pricing.offers[1].cta.href);
  });
});
