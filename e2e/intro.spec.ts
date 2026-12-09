import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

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
    await expect(page.getByText("You'll talk with Zach Chaco, Sari Sari's CEO and co-founder.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "What to expect" })).toBeVisible();
    await expect(page.getByRole("list", { name: "What to expect" }).getByRole("listitem")).toHaveCount(3);
    await expect(page.locator("main h3")).toHaveCount(3);
    for (const card of await page.locator("main h3").all()) await expect(card).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Teams we've worked with" })).toBeVisible();
    await expect(page.locator("main .marquee-track")).toBeVisible();
    // No closing band: the calendar is the page's one action.
    await expect(page.locator("#cta-h")).toHaveCount(0);

    await expect(fallback(page)).toHaveText("Calendar not loading? Open it in Calendly.");
    await expect(fallback(page)).toHaveAttribute("href", CALL);
    await expect(fallback(page)).toHaveAttribute("target", "_blank");
    await expect(fallback(page)).toHaveAttribute("data-track", "intro_fallback_book_call");

    await expect(calendar(page)).toHaveCount(1);
    await expect(calendar(page)).toHaveAttribute("src", `${CALL}?hide_gdpr_banner=1`);
    await expect(page.locator(".calendly-inline-widget")).toHaveAttribute("aria-busy", "false");
    await expect(page.locator(`script[src="${WIDGET_SRC}"]`)).toHaveCount(1);

    await expectNoSeriousA11yViolations(page);
  });

  test("?offer=<slug> shows that offer's calendar; an unknown offer shows the intro call", async ({ page, request }) => {
    await page.goto("/intro?offer=the-audit");
    await expect(calendar(page)).toHaveAttribute("src", `${AUDIT}?hide_gdpr_banner=1`);
    await expect(fallback(page)).toHaveAttribute("href", AUDIT);
    await expect(fallback(page)).toHaveAttribute("data-track", "intro_fallback_book_audit");

    await page.goto("/intro?offer=nope");
    await expect(calendar(page)).toHaveAttribute("src", `${CALL}?hide_gdpr_banner=1`);
    await expect(fallback(page)).toHaveAttribute("href", CALL);
    await expect(fallback(page)).toHaveAttribute("data-track", "intro_fallback_book_call");

    // One canonical, /intro, whatever the query string says.
    for (const path of ["/intro", "/intro?offer=the-audit", "/intro?offer=nope"]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
      expect(canonicals(await res.text()), path).toEqual([`${SITE}/intro`]);
    }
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
      ["utm_source", "linkedin"],
      ["utm_medium", "social"],
    ]);
    expect(src).not.toContain("SECRET");
    expect(src).not.toContain("gclid");

    await page.getByRole("button", { name: "Your privacy choices" }).click();
    await expect(page.getByText("Tracking off on this device")).toBeVisible();
    await expect(calendar(page)).toHaveCount(1);
    await expect(calendar(page)).toHaveAttribute("src", `${CALL}?hide_gdpr_banner=1`);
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
    await expect(calendar(page)).toHaveAttribute("src", `${CALL}?hide_gdpr_banner=1`);
  });

  test("/start's own buttons still open Calendly directly, in a new tab", async ({ page }) => {
    await page.goto("/start");
    // The page's own buttons. (Its closing band is the site-wide one, which goes to /intro.)
    for (const label of ["start_header_book_call", "start_hero_book_call", "start_faq_book_call"]) {
      const link = page.locator(`a[data-track="${label}"]`);
      await expect(link, label).toHaveAttribute("href", CALL);
      await expect(link, label).toHaveAttribute("target", "_blank");
    }
    await expect(page.locator('a[data-track="start_pricing_book_audit"]')).toHaveAttribute("href", AUDIT);
    await expect(page.getByRole("navigation")).toHaveCount(0);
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
