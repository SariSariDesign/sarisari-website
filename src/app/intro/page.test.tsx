import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { hero, intro } from "@/content/site";
import IntroPage, { metadata } from "./page";

type Search = Record<string, string | string[] | undefined>;

async function page(search?: Search) {
  const html = renderToStaticMarkup(await IntroPage(search ? { searchParams: Promise.resolve(search) } : {}));
  return new DOMParser().parseFromString(html, "text/html");
}

const fallback = (doc: Document) => doc.querySelector("a[data-track^='intro_fallback']")!;

describe("/intro", () => {
  it("has a logo-only header: one link, to the homepage, and no navigation", async () => {
    const doc = await page();
    const links = [...doc.querySelectorAll("header a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/"]);
    expect(links[0].getAttribute("aria-label")).toBe("Sari Sari Design home");
    expect(doc.querySelectorAll("nav")).toHaveLength(0);
    expect(doc.querySelectorAll("header button")).toHaveLength(0);
  });

  it("says what the call is and who it is with", async () => {
    const doc = await page();
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
    expect(doc.querySelector("h1")?.textContent).toBe(intro.title);
    const text = doc.body.textContent ?? "";
    for (const copy of [intro.eyebrow, intro.subhead]) expect(text).toContain(copy);
    expect(text).toContain("Book a 30-minute call with Zach");
    expect(text).toContain("We’ll help you map the right scope, timeline, and next steps.");
    const headshot = doc.querySelector('main img[alt="Zach Chaco"]');
    expect(headshot).not.toBeNull();
    expect(headshot?.getAttribute("src")).toContain("zach-chaco.jpg");
  });

  it("lists three things to expect, as cards under their own heading", async () => {
    const doc = await page();
    const heading = [...doc.querySelectorAll("h2")].find((h) => h.textContent === intro.expectHeading);
    expect(heading?.id).toBeTruthy();
    const list = doc.querySelector(`ul[aria-labelledby="${heading?.id}"]`);
    const cards = [...(list?.querySelectorAll(":scope > li") ?? [])];
    expect(cards.map((li) => li.querySelector("h3")?.textContent)).toEqual(intro.expect.map((e) => e.title));
    expect(cards.map((li) => li.querySelector("p")?.textContent)).toEqual(intro.expect.map((e) => e.body));
    expect(cards).toHaveLength(3);
  });

  it("shows the client logos under a proof heading", async () => {
    const doc = await page();
    expect([...doc.querySelectorAll("h2")].map((h) => h.textContent)).toEqual([intro.expectHeading, intro.proofHeading]);
    const text = doc.body.textContent ?? "";
    for (const logo of hero.marquee.logos) expect(text).toContain(logo.name);
  });

  it("is distraction-free: the footer without the closing band", async () => {
    const doc = await page();
    expect(doc.querySelector("#cta-h")).toBeNull();
    expect(doc.querySelectorAll("footer")).toHaveLength(1);
    expect(doc.querySelector("[data-track='footer_cta_book_call']")).toBeNull();
  });

  it("books the intro call by default, and with no search params at all", async () => {
    for (const doc of [await page(), await page({})]) {
      expect(fallback(doc).getAttribute("href")).toBe("https://calendly.com/sarisari/30min");
      expect(fallback(doc).getAttribute("data-track")).toBe("intro_fallback_book_call");
    }
  });

  it.each([
    ["the-audit", "https://calendly.com/sarisari/the-audit", "intro_fallback_book_audit"],
    ["the-diagnostic", "https://calendly.com/sarisari/sari-sari-activation-sprint-intro-call", "intro_fallback_book_diagnostic"],
    ["design-plus", "https://calendly.com/sarisari/design-plus", "intro_fallback_book_design_plus"],
    ["the-design-partner", "https://calendly.com/sarisari/the-design-partner", "intro_fallback_book_design_partner"],
  ])("?offer=%s books that offer's calendar", async (offer, url, label) => {
    const doc = await page({ offer });
    expect(fallback(doc).getAttribute("href")).toBe(url);
    expect(fallback(doc).getAttribute("data-track")).toBe(label);
  });

  it.each([
    ["an unknown offer", "nope"],
    ["an empty offer", ""],
    ["a repeated offer", ["the-audit", "the-diagnostic"]],
    ["an object key", "constructor"],
    ["a URL", "https://evil.example/x"],
  ])("falls back to the intro call for %s", async (_name, offer) => {
    const doc = await page({ offer });
    expect(fallback(doc).getAttribute("href")).toBe("https://calendly.com/sarisari/30min");
    expect(fallback(doc).getAttribute("data-track")).toBe("intro_fallback_book_call");
  });

  describe("secondary contact-form link", () => {
    const contactLink = (doc: Document) => doc.querySelector<HTMLAnchorElement>("main a[data-track='intro_contact_form']");

    it.each([
      ["the default calendar", undefined],
      ["an offer's calendar", { offer: "the-audit" }],
    ])("is a same-tab 'Shoot us an email' link to the contact form, in main, for %s", async (_name, search) => {
      const doc = await page(search);
      const link = contactLink(doc);
      expect(link).not.toBeNull();
      expect(link?.textContent?.trim()).toBe(intro.contactLink.label);
      expect(link?.textContent?.trim()).toBe("Shoot us an email");
      expect(doc.querySelector("main")?.textContent).toContain(
        "Not ready for a call? Shoot us an email and we’ll get back to you within 1 business day.",
      );
      expect(link?.getAttribute("href")).toBe("/contact#hello-h");
      expect(link?.getAttribute("href")).toBe(intro.contactLink.href);
      expect(link?.hasAttribute("target")).toBe(false);
    });

    it("sits after the calendar fallback and before 'What to expect'", async () => {
      const doc = await page();
      const link = contactLink(doc)!;
      const expectHeading = [...doc.querySelectorAll("h2")].find((h) => h.textContent === intro.expectHeading)!;
      const after = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      expect(after(fallback(doc), link)).toBe(true);
      expect(after(link, expectHeading)).toBe(true);
    });

    it("is an underlined inline link, not a filled button", async () => {
      const link = contactLink(await page())!;
      expect(link.className).toContain("underline");
      expect(link.className).toContain("underline-offset-2");
      expect(link.className).not.toContain("bg-primary");
    });
  });

  it("has one canonical, /intro, whatever the query string", () => {
    expect(metadata.alternates?.canonical).toBe("/intro");
    expect(metadata.title).toBe(intro.meta.title);
    expect(metadata.description).toBe(intro.meta.description);
    expect(metadata.robots).toBeUndefined();
  });
});
