import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  AUDIT_BOOKING_URL,
  BOOKING_URL,
  DESIGN_PLUS_BOOKING_URL,
  DIAGNOSTIC_BOOKING_URL,
  footerCta,
} from "../src/content/site";
import { squeeze } from "../src/content/squeeze";

/**
 * The on-site booking page (/intro), the buttons that lead to it, and the thank-you page a
 * booking ends on. Nothing here reaches Calendly: its embed script is replaced by a stub that
 * puts an iframe in the page the way the real one does, and every other request to a
 * calendly.com host is aborted. So the tests read the iframe's `src`, never its content.
 *
 * Not covered here, because it can't be done offline: Calendly's own frame reporting a real
 * booking and the top window moving to /thank-you/<offer>. That is unit-tested
 * (CalendlyInline.test.tsx) and needs one live booking after deploy.
 */

const WIDGET_SRC = "https://assets.calendly.com/assets/external/widget.js";
const CALL = "https://calendly.com/sarisari/30min";
const AUDIT = "https://calendly.com/sarisari/the-audit";
const SITE = "https://www.sarisari.design";

const STUB_WIDGET = `
window.Calendly = {
  initInlineWidget({ url, parentElement }) {
    const f = document.createElement("iframe");
    f.title = "Stub Calendly";
    f.src = url;
    parentElement.appendChild(f);
  },
};
`;

async function expectNoSeriousA11yViolations(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

test.beforeEach(async ({ context }) => {
  await context.route(/googletagmanager\.com|google-analytics\.com/, (route) => route.abort());
  await context.route(/^https:\/\/([a-z0-9-]+\.)*calendly\.com\//, (route) =>
    route.request().url() === WIDGET_SRC
      ? route.fulfill({ contentType: "application/javascript", body: STUB_WIDGET })
      : route.abort(),
  );
});

const calendar = (page: Page) => page.locator('.calendly-inline-widget iframe[title="Stub Calendly"]');
const fallback = (page: Page) => page.locator('a[data-track^="intro_fallback"]');
const query = (url: string | null) => [...new URL(url ?? "").searchParams.entries()];

/** The page is interactive once the journey recorder (mounted last in the layout) has run. */
const hydrated = (page: Page) =>
  expect.poll(() => page.evaluate(() => window.sessionStorage.getItem("ss_journey"))).not.toBeNull();

const canonicals = (html: string) => [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);

/** A logo-only header: one link, to the homepage, and no navigation anywhere on the page. */
async function expectLogoOnlyHeader(page: Page) {
  const header = page.getByRole("banner");
  await expect(header.getByRole("link")).toHaveCount(1);
  await expect(header.getByRole("link")).toHaveAttribute("href", "/");
  await expect(header.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("navigation")).toHaveCount(0);
}

test.describe("/intro", () => {
  test("is a distraction-free booking page with the intro call's calendar", async ({ page }) => {
    await page.goto("/intro");
    await expectLogoOnlyHeader(page);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("img", { name: "Zach Chaco" })).toBeVisible();
    await expect(page.getByText("Book a 30-minute call with Zach")).toBeVisible();
    await expect(page.getByText("We’ll help you map the right scope, timeline, and next steps.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "What to expect" })).toBeVisible();
    await expect(page.getByRole("list", { name: "What to expect" }).getByRole("listitem")).toHaveCount(3);
    await expect(page.locator("main h3")).toHaveCount(3);
    for (const card of await page.locator("main h3").all()) await expect(card).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Teams we’ve worked with" })).toBeVisible();
    await expect(page.locator("main .marquee-track")).toBeVisible();
    // No closing band: the calendar is the page's one action.
    await expect(page.locator("#cta-h")).toHaveCount(0);

    await expect(fallback(page)).toHaveText("Calendar not loading? Open it in Calendly.");
    await expect(fallback(page)).toHaveAttribute("href", CALL);
    await expect(fallback(page)).toHaveAttribute("target", "_blank");
    await expect(fallback(page)).toHaveAttribute("data-track", "intro_fallback_book_call");

    await expect(calendar(page)).toHaveCount(1);
    await expect(calendar(page)).toHaveAttribute("src", `${CALL}?hide_gdpr_banner=1&hide_event_type_details=1`);
    await expect(page.locator(".calendly-inline-widget")).toHaveAttribute("aria-busy", "false");
    await expect(page.locator(`script[src="${WIDGET_SRC}"]`)).toHaveCount(1);

    await expectNoSeriousA11yViolations(page);
  });

  test("?offer=<slug> shows that offer's calendar; an unknown offer shows the intro call", async ({ page, request }) => {
    await page.goto("/intro?offer=the-audit");
    await expect(calendar(page)).toHaveAttribute("src", `${AUDIT}?hide_gdpr_banner=1&hide_event_type_details=1`);
    await expect(fallback(page)).toHaveAttribute("href", AUDIT);
    await expect(fallback(page)).toHaveAttribute("data-track", "intro_fallback_book_audit");

    await page.goto("/intro?offer=nope");
    await expect(calendar(page)).toHaveAttribute("src", `${CALL}?hide_gdpr_banner=1&hide_event_type_details=1`);
    await expect(fallback(page)).toHaveAttribute("href", CALL);
    await expect(fallback(page)).toHaveAttribute("data-track", "intro_fallback_book_call");

    // One canonical, /intro, whatever the query string says.
    for (const path of ["/intro", "/intro?offer=the-audit", "/intro?offer=nope"]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
      expect(canonicals(await res.text()), path).toEqual([`${SITE}/intro`]);
    }
  });

  for (const [name, path] of [
    ["default calendar", "/intro"],
    ["offer-specific calendar", "/intro?offer=the-audit"],
  ] as const) {
    test(`${name}: a quiet 'Shoot us an email' link in main goes to the contact form in the same tab`, async ({
      page,
    }) => {
      await page.goto(path);
      const link = page.getByRole("main").getByRole("link", { name: "Shoot us an email" });
      await expect(link).toHaveCount(1);
      await expect(page.getByRole("main")).toContainText(
        "Not ready for a call? Shoot us an email and we’ll get back to you within 1 business day.",
      );
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute("href", "/contact#hello-h");
      await expect(link).toHaveAttribute("data-track", "intro_contact_form");
      await expect(link).not.toHaveAttribute("target");
      // Booking stays primary: the calendar and its fallback come first, then this link, then "What to expect".
      const y = async (l: ReturnType<Page["locator"]>) => (await l.boundingBox())!.y;
      expect(await y(fallback(page))).toBeLessThan(await y(link));
      expect(await y(link)).toBeLessThan(await y(page.getByRole("heading", { level: 2, name: "What to expect" })));
      await expectNoSeriousA11yViolations(page);
    });
  }

  test("the contact-link destination exists: /contact has the form under #hello-h", async ({ page }) => {
    await page.goto("/contact#hello-h");
    await expect(page.locator("#hello-h")).toHaveCount(1);
    await expect(page.locator('section[aria-labelledby="hello-h"] form')).toHaveCount(1);
  });

  test("a tagged landing books with its UTM tags only, and the opt-out restarts the calendar without them", async ({
    page,
  }) => {
    await page.goto("/intro?utm_source=linkedin&utm_medium=social&gclid=SECRET");
    await expect(calendar(page)).toHaveAttribute("src", /utm_source=linkedin/);
    const src = await calendar(page).getAttribute("src");
    expect(src?.split("?")[0]).toBe(CALL);
    expect(query(src)).toEqual([
      ["hide_gdpr_banner", "1"],
      ["hide_event_type_details", "1"],
      ["utm_source", "linkedin"],
      ["utm_medium", "social"],
    ]);
    expect(src).not.toContain("SECRET");
    expect(src).not.toContain("gclid");

    await page.getByRole("button", { name: "Your privacy choices" }).click();
    await expect(page.getByText("Tracking off on this device")).toBeVisible();
    await expect(calendar(page)).toHaveCount(1);
    await expect(calendar(page)).toHaveAttribute("src", `${CALL}?hide_gdpr_banner=1&hide_event_type_details=1`);
    await expect(fallback(page)).toHaveAttribute("href", CALL);
    // The tags leave the address bar too, so Calendly's script finds none there to copy.
    expect(page.url()).not.toContain("utm_");
    expect(new URL(page.url()).pathname).toBe("/intro");
  });

  test("a forged 'booked' message from the page or a same-origin frame goes nowhere", async ({ page }) => {
    await page.goto("/intro");
    await expect(calendar(page)).toHaveCount(1);
    await hydrated(page);

    // From the page itself.
    await page.evaluate(() => window.postMessage({ event: "calendly.event_scheduled" }, "*"));
    // From a frame on this site's own origin, naming a destination of its own.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const frame = document.createElement("iframe");
          frame.title = "Forged";
          frame.srcdoc = `<script>parent.postMessage({ event: "calendly.event_scheduled", payload: { event: { uri: "https://evil.example/x" } } }, "*")</script>`;
          frame.addEventListener("load", () => resolve());
          document.body.appendChild(frame);
        }),
    );
    await page.waitForTimeout(500);
    expect(new URL(page.url()).pathname).toBe("/intro");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});

test.describe("general 'Book a call' buttons", () => {
  test("lead to /intro in the same tab, without a page reload", async ({ page, isMobile }) => {
    await page.goto("/");
    const labels = ["hero_book_call", "footer_cta_book_call", ...(isMobile ? [] : ["nav_book_call"])];
    for (const label of labels) {
      const link = page.locator(`a[data-track="${label}"]`);
      await expect(link, label).toHaveCount(1);
      await expect(link, label).toHaveAttribute("href", "/intro");
      await expect(link, label).not.toHaveAttribute("target");
    }

    await hydrated(page);
    await page.evaluate(() => ((window as unknown as { __sameDocument?: boolean }).__sameDocument = true));
    await page.locator('#hero a[data-track="hero_book_call"]').click();
    await expect(page).toHaveURL(/\/intro$/, { timeout: 30_000 });
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
    await expect(calendar(page)).toHaveAttribute("src", `${CALL}?hide_gdpr_banner=1&hide_event_type_details=1`);
  });

});

/**
 * /start protects a live Google Ads campaign: every booking link on it goes straight to
 * Calendly in a new tab, from the first paint and after a Scorecard is requested.
 * Requests to Calendly are aborted (beforeEach) and the Scorecard API is mocked: no live writes.
 */
test.describe("/start keeps its direct Calendly links", () => {
  const direct = [
    ["start_header_book_call", squeeze.cta.href],
    ["start_hero_book_call", squeeze.hero.cta.href],
    ["start_faq_book_call", squeeze.cta.href],
    ["footer_cta_book_call", BOOKING_URL], // the closing band, as it was before /intro existed
    ...squeeze.pricing.offers.map((o) => [`start_pricing_${bookTarget(o.cta.href)}`, o.cta.href] as const),
  ] as const;

  function bookTarget(href: string) {
    return href === AUDIT_BOOKING_URL
      ? "book_audit"
      : href === DIAGNOSTIC_BOOKING_URL
        ? "book_diagnostic"
        : href === DESIGN_PLUS_BOOKING_URL
          ? "book_design_plus"
          : "book_design_partner";
  }

  async function expectDirect(page: Page) {
    for (const [label, href] of direct) {
      const link = page.locator(`a[data-track="${label}"]`);
      await expect(link, label).toHaveCount(1);
      await expect(link, label).toHaveAttribute("href", href);
      await expect(link, label).toHaveAttribute("target", "_blank");
      await expect(link, label).toHaveAttribute("rel", "noopener noreferrer");
    }
    await expect(page.locator('a[href^="/intro"]')).toHaveCount(0);
    await expect(page.getByRole("navigation")).toHaveCount(0);
  }

  async function requestScorecard(page: Page, duplicate: boolean) {
    let requests = 0;
    await page.route("**/api/scorecard-request", (route) => {
      requests += 1;
      return route.fulfill({ json: { ok: true, duplicate } });
    });
    const form = page.locator("#scorecard");
    await form.getByLabel("Name", { exact: true }).fill("Ada Lovelace");
    await form.getByLabel("Company", { exact: true }).fill("Engines");
    await form.getByLabel("Work email").fill("ada@example.com");
    await form.getByLabel("Funding stage").selectOption("Seed");
    await form.getByLabel(/company website/i).fill("engines.io");
    await form.getByRole("button", { name: squeeze.scorecard.submitLabel }).click();
    return () => requests;
  }

  test("header, hero, FAQ, offer cards and closing band", async ({ page }) => {
    await page.goto("/start");
    await expectDirect(page);
    // The closing band reads exactly as the site-wide one does.
    await expect(page.locator("#cta-h")).toHaveText(footerCta.headline);
    await expect(page.locator('a[data-track="footer_cta_scorecard"]')).toHaveAttribute("href", footerCta.secondary.href);
  });

  for (const [name, duplicate, heading] of [
    ["done", false, "Your scorecard is on its way."],
    ["duplicate", true, "You've already got one on the way."],
  ] as const) {
    test(`the ${name} Scorecard confirmation books the Diagnostic directly, and nothing else changes`, async ({ page }) => {
      await page.goto("/start");
      await hydrated(page);
      const requests = await requestScorecard(page, duplicate);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      expect(requests()).toBe(1);

      const confirmation = page.locator('a[data-track="scorecard_confirmation_book_diagnostic"]');
      await expect(confirmation).toHaveCount(1);
      await expect(confirmation).toHaveAttribute("href", DIAGNOSTIC_BOOKING_URL);
      await expect(confirmation).toHaveAttribute("href", squeeze.pricing.offers[1].cta.href);
      await expect(confirmation).toHaveAttribute("target", "_blank");
      await expect(confirmation).toHaveAttribute("rel", "noopener noreferrer");
      await expectDirect(page); // still no /intro anchor, and the other links are as they were
    });
  }

  test("the standalone Scorecard page still books the Diagnostic on the site, in the same tab", async ({ page }) => {
    await page.goto("/scorecard-preview");
    await hydrated(page);
    await page.route("**/api/scorecard-request", (route) => route.fulfill({ json: { ok: true, duplicate: false } }));
    await page.getByLabel("Name", { exact: true }).fill("Ada Lovelace");
    await page.getByLabel("Company", { exact: true }).fill("Engines");
    await page.getByLabel("Work email").fill("ada@example.com");
    await page.getByLabel("Funding stage").selectOption("Seed");
    await page.getByLabel(/company website/i).fill("engines.io");
    await page.getByRole("button", { name: /get your free activation scorecard/i }).click();
    const confirmation = page.locator('a[data-track="scorecard_confirmation_book_diagnostic"]');
    await expect(confirmation).toHaveAttribute("href", "/intro?offer=the-diagnostic");
    await expect(confirmation).not.toHaveAttribute("target");
  });
});

test.describe("/thank-you/<offer>", () => {
  const WAIT_LINKS = ["/work/kenchan-ramen", "/work/funding-solutions", "/work/lendzi", "/work/disco", "/#process", "/#pricing"];

  for (const offer of ["call", "the-audit"]) {
    test(`${offer}: logo-only header, work and services buttons, and the 'While you wait' links`, async ({
      page,
      request,
    }) => {
      await page.goto(`/thank-you/${offer}`);
      await expectLogoOnlyHeader(page);
      await expect(page.getByRole("heading", { level: 1, name: "You're booked." })).toBeVisible();

      await expect(page.locator('a[data-track="thank_you_work"]')).toHaveAttribute("href", "/work");
      await expect(page.locator('a[data-track="thank_you_services"]')).toHaveAttribute("href", "/services");
      await expect(page.locator('a[data-track="thank_you_scorecard"]')).toHaveAttribute("href", "/scorecard-preview");

      await expect(page.getByRole("heading", { level: 2, name: "While you wait" })).toBeVisible();
      const list = page.getByRole("list", { name: "While you wait" });
      expect(await list.getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href")))).toEqual(
        WAIT_LINKS,
      );
      for (const href of ["/work", "/services", ...WAIT_LINKS]) {
        await expect(page.locator(`main a[href="${href}"]`), href).toBeVisible();
        expect((await request.get(href)).status(), href).toBe(200);
      }
      await expect(page.locator('a[href*="nutrisnap"]')).toHaveCount(0);

      const html = await (await request.get(`/thank-you/${offer}`)).text();
      expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
      expect(canonicals(html)).toHaveLength(0);

      await expectNoSeriousA11yViolations(page);
    });
  }
});
