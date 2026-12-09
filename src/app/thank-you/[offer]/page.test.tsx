import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { caseStudies } from "@/content/case-studies";
import { SCORECARD_URL, thankYou } from "@/content/site";
import { OFFER_SLUGS } from "@/lib/booking";
import ThankYouPage, { dynamicParams, generateMetadata, generateStaticParams } from "./page";

const props = (offer: string) => ({ params: Promise.resolve({ offer }) });

async function page(offer: string) {
  const html = renderToStaticMarkup(await ThankYouPage(props(offer)));
  return new DOMParser().parseFromString(html, "text/html");
}

const tracked = (doc: Document, label: string) => doc.querySelector(`a[data-track="${label}"]`);
const hrefs = (doc: Document, scope = "a") => [...doc.querySelectorAll(scope)].map((a) => a.getAttribute("href"));

describe("/thank-you/[offer]", () => {
  it("has a logo-only header: one link, to the homepage, and no navigation", async () => {
    const doc = await page("call");
    expect(hrefs(doc, "header a")).toEqual(["/"]);
    expect(doc.querySelector("header a")?.getAttribute("aria-label")).toBe("Sari Sari Design home");
    expect(doc.querySelectorAll("nav")).toHaveLength(0);
    expect(doc.querySelectorAll("header button")).toHaveLength(0);
  });

  it("offers the work and the services pages as its two buttons", async () => {
    const doc = await page("call");
    const work = tracked(doc, "thank_you_work");
    expect(work?.getAttribute("href")).toBe("/work");
    expect(work?.textContent).toBe("See our work");
    const services = tracked(doc, "thank_you_services");
    expect(services?.getAttribute("href")).toBe("/services");
    expect(services?.textContent).toBe("How we work & pricing");
    for (const link of [work, services]) expect(link?.hasAttribute("target")).toBe(false);
  });

  it("keeps the Scorecard nudge", async () => {
    const doc = await page("call");
    expect(doc.body.textContent).toContain(thankYou.next);
    const scorecard = tracked(doc, "thank_you_scorecard");
    expect(scorecard?.getAttribute("href")).toBe(SCORECARD_URL);
    expect(scorecard?.textContent).toBe("Get free Scorecard");
  });

  it("has no 'Back to home' button and no Capabilities Deck", async () => {
    const doc = await page("call");
    expect(tracked(doc, "thank_you_home")).toBeNull();
    expect(doc.body.textContent).not.toMatch(/back to home|capabilities|deck/i);
    expect(hrefs(doc).filter((href) => href === "/")).toHaveLength(1); // the logo
  });

  it("lists every published case study, then how we work and pricing, under 'While you wait'", async () => {
    const doc = await page("call");
    const heading = [...doc.querySelectorAll("h2")].find((h) => h.textContent === "While you wait");
    expect(heading?.id).toBeTruthy();
    const list = doc.querySelector(`ul[aria-labelledby="${heading?.id}"]`);
    const links = [...(list?.querySelectorAll("a") ?? [])];
    expect(links.map((a) => [a.getAttribute("href"), a.getAttribute("data-track")])).toEqual([
      ["/work/kenchan-ramen", "thank_you_work_kenchan_ramen"],
      ["/work/funding-solutions", "thank_you_work_funding_solutions"],
      ["/work/lendzi", "thank_you_work_lendzi"],
      ["/work/disco", "thank_you_work_disco"],
      ["/#process", "thank_you_process"],
      ["/#pricing", "thank_you_pricing"],
    ]);
    expect(links.map((a) => a.textContent)).toEqual([
      "Kenchan Ramen",
      "Funding Solutions",
      "Lendzi",
      "Disco",
      "How we work",
      "Pricing",
    ]);
    for (const link of links) expect(link.hasAttribute("target")).toBe(false);
    // Each study's headline sits beside its link.
    for (const study of caseStudies.filter((c) => c.status === "published")) {
      expect(list?.textContent).toContain(study.page!.title);
    }
  });

  it("never links a draft case study", async () => {
    const drafts = caseStudies.filter((c) => c.status !== "published");
    expect(drafts.map((c) => c.slug)).toContain("nutrisnap");
    for (const offer of OFFER_SLUGS) {
      const doc = await page(offer);
      for (const draft of drafts) {
        expect(hrefs(doc)).not.toContain(`/work/${draft.slug}`);
        expect(doc.body.textContent).not.toContain(draft.client);
      }
    }
  });

  it.each(OFFER_SLUGS)("%s: shows the offer's name and its prep checklist", async (offer) => {
    const doc = await page(offer);
    const o = thankYou.offers[offer];
    expect(doc.querySelector("h1")?.textContent).toBe(thankYou.title);
    expect(doc.body.textContent).toContain(o.name);
    expect([...doc.querySelectorAll("ol > li")].map((li) => li.lastElementChild?.textContent)).toEqual(o.prep);
  });

  it.each(OFFER_SLUGS)("%s: stays noindex, nofollow, with no canonical", async (offer) => {
    const metadata = await generateMetadata(props(offer));
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toBeUndefined();
    expect(metadata.title).toBe(`Booked: ${thankYou.offers[offer].name}`);
  });

  it("is built for exactly the five offers", () => {
    expect(generateStaticParams().map((p) => p.offer).sort()).toEqual([...OFFER_SLUGS].sort());
    expect(dynamicParams).toBe(false);
  });
});
