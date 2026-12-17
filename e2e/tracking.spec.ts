import { expect, test } from "@playwright/test";

// Every request to Google is blocked and recorded: these tests never call Google, and they
// prove localhost (like a Vercel preview) loads no GTM.
test.beforeEach(async ({ page, context }) => {
  await context.route(/googletagmanager\.com|google-analytics\.com/, (route) => route.abort());
  page.on("request", (r) => {
    if (/googletagmanager\.com/.test(r.url())) throw new Error(`GTM requested: ${r.url()}`);
  });
});

type Layer = unknown[];
const layer = (page: import("@playwright/test").Page) =>
  page.evaluate(() =>
    ((window as unknown as { dataLayer?: unknown[] }).dataLayer ?? []).map((e) =>
      Object.prototype.toString.call(e) === "[object Arguments]" ? Array.from(e as ArrayLike<unknown>) : e,
    ),
  ) as Promise<Layer>;

test("consent defaults are set, and GTM does not load off the production hostnames", async ({ page }) => {
  await page.goto("/");
  const dl = await layer(page);
  expect(dl[0]).toMatchObject(["consent", "default", { analytics_storage: "denied" }]);
  expect(dl[1]).toMatchObject(["consent", "default", { analytics_storage: "granted" }]);
  expect(dl.some((e) => (e as { event?: string }).event === "gtm.js")).toBe(false);
  expect(await page.locator('script[src*="googletagmanager"]').count()).toBe(0);
});

test("footer privacy choices: opt out, see it, and it is re-applied on the next page", async ({ page }) => {
  await page.goto("/contact");
  const button = page.getByRole("button", { name: "Your privacy choices" });
  await button.click();
  await expect(page.getByText("Tracking off on this device")).toBeVisible();
  await page.goto("/work");
  const dl = await layer(page);
  expect(dl[2]).toMatchObject(["consent", "update", { ad_storage: "denied", analytics_storage: "denied" }]);
  await expect(page.getByText("Tracking off on this device")).toBeVisible();
});

test("booking_success fires once per booking, not again on reload", async ({ page }) => {
  await page.goto("/thank-you/the-audit?invitee_uuid=e2e-booking-0001&invitee_email=a%40b.com");
  await expect(page).toHaveURL(/invitee_uuid=e2e-booking-0001$/); // personal data stripped
  const count = async () =>
    (await layer(page)).filter((e) => (e as { event?: string }).event === "booking_success").length;
  await expect.poll(count).toBe(1);
  await page.reload();
  await page.waitForLoadState("networkidle");
  expect(await count()).toBe(0);
});

test("main CTAs carry stable data-track labels", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('#hero [data-track="hero_book_call"]')).toHaveCount(1);
  await expect(page.locator('[data-track="footer_cta_book_call"]')).toHaveCount(1);
  await expect(page.locator('[data-track="pricing_book_audit"]')).toHaveCount(1);
});

test("clicking a CTA pushes exactly one cta_clicked with its data-track label", async ({ page }) => {
  await page.goto("/");
  // Interactive once the journey recorder (which owns the click listener) has run.
  await expect.poll(() => page.evaluate(() => window.sessionStorage.getItem("ss_journey"))).not.toBeNull();

  // The hero CTA is an in-site link: the page is swapped without a reload, so the dataLayer survives.
  await page.evaluate(() => ((window as unknown as { __sameDocument?: boolean }).__sameDocument = true));
  await page.locator('#hero [data-track="hero_book_call"]').click();
  await expect(page).toHaveURL(/\/intro$/, { timeout: 30_000 });
  expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);

  const clicks = (await layer(page)).filter((e) => (e as { event?: string }).event === "cta_clicked");
  expect(clicks).toEqual([{ event: "cta_clicked", cta_label: "hero_book_call" }]); // the label only
});

test("the /intro 'Shoot us an email' link pushes exactly one cta_clicked, and submits nothing", async ({ page, context }) => {
  // No live calls: Calendly is aborted, and any write to the contact API fails the test.
  await context.route(/^https:\/\/([a-z0-9-]+\.)*calendly\.com\//, (route) => route.abort());
  const writes: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/api/") && r.method() !== "GET") writes.push(`${r.method()} ${r.url()}`);
  });

  await page.goto("/intro");
  await expect.poll(() => page.evaluate(() => window.sessionStorage.getItem("ss_journey"))).not.toBeNull();
  await page.evaluate(() => ((window as unknown as { __sameDocument?: boolean }).__sameDocument = true));
  await expect(page.getByRole("main")).toContainText(
    "Not ready for a call? Shoot us an email and we’ll get back to you within 1 business day.",
  );
  await page.getByRole("main").getByRole("link", { name: "Shoot us an email" }).click();
  await expect(page).toHaveURL(/\/contact#hello-h$/, { timeout: 30_000 });
  expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);

  const clicks = (await layer(page)).filter((e) => (e as { event?: string }).event === "cta_clicked");
  expect(clicks).toEqual([{ event: "cta_clicked", cta_label: "intro_contact_form" }]);
  expect(writes).toEqual([]);
});

test("the visitor journey records in-site navigation, and the privacy opt-out deletes it", async ({ page }) => {
  type Journey = { v: number; events: { t: string; p?: string; l?: string; at: number }[] } | null;
  const journey = () =>
    page.evaluate(() => JSON.parse(window.sessionStorage.getItem("ss_journey") ?? "null")) as Promise<Journey>;
  const pages = async () => ((await journey())?.events ?? []).filter((e) => e.t === "page").map((e) => e.p);

  await page.goto("/");
  await expect.poll(pages).toEqual(["/"]);

  // An in-site link: the App Router swaps the page without a reload.
  await page.evaluate(() => ((window as unknown as { __sameDocument?: boolean }).__sameDocument = true));
  await page.getByRole("link", { name: "See all work" }).click();
  await expect(page).toHaveURL(/\/work$/);
  expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
  await expect.poll(pages).toEqual(["/", "/work"]);

  const stored = await journey();
  expect(stored?.v).toBe(1);
  // Pathnames and data-track labels only.
  for (const e of stored?.events ?? []) expect(Object.keys(e).sort()).toEqual(e.t === "page" ? ["at", "p", "t"] : ["at", "l", "t"]);

  await page.getByRole("button", { name: "Your privacy choices" }).click();
  await expect(page.getByText("Tracking off on this device")).toBeVisible();
  expect(await page.evaluate(() => window.sessionStorage.getItem("ss_journey"))).toBeNull();

  // And nothing is recorded afterwards, on this page or the next.
  await page.goto("/contact");
  await expect(page.getByText("Tracking off on this device")).toBeVisible();
  expect(await page.evaluate(() => window.sessionStorage.getItem("ss_journey"))).toBeNull();
});

// ---- Booking attribution, through the real UI ----
// A visitor follows a real "Book a call" button to the booking page, uses its Calendly link,
// and the test reads the URL the browser asks Calendly for. Every request to Calendly is aborted: no booking page loads, nothing is sent.
test.describe("booking links carry campaign tags to Calendly", () => {
  type Page = import("@playwright/test").Page;
  const PLAIN = "https://calendly.com/sarisari/30min";
  const CLICK_IDS = ["gclid", "gbraid", "wbraid"];

  /** Every page load the browser asked Calendly for in this test (all aborted). */
  let asked: string[] = [];

  test.beforeEach(async ({ context }) => {
    asked = [];
    // Context-wide, so it also covers the new tab a booking link opens.
    await context.route(/^https:\/\/([a-z0-9-]+\.)*calendly\.com\//, (route) => {
      if (route.request().isNavigationRequest()) asked.push(route.request().url());
      return route.abort();
    });
  });

  /**
   * The Calendly link on the booking page (/intro): "Calendar not loading? Open it in Calendly."
   * It is the one general booking link that still points at Calendly. (The embedded calendar
   * never starts here: Calendly's script is aborted with every other request to Calendly.)
   */
  const bookingLink = (page: Page) => page.locator('a[data-track="intro_fallback_book_call"]');

  /** The closing band's "Book a call" (on every page, at every viewport width): in-site, to /intro. */
  async function toIntro(page: Page) {
    await page.evaluate(() => ((window as unknown as { __sameDocument?: boolean }).__sameDocument = true));
    await page.locator('a[data-track="footer_cta_book_call"]').click();
    await expect(page).toHaveURL(/\/intro$/, { timeout: 30_000 });
    // No reload on the way: the tags are only held in memory.
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
  }

  /** The page is interactive once the journey recorder (mounted after BookingAttribution) has run. */
  const hydrated = (page: Page) =>
    expect.poll(() => page.evaluate(() => window.sessionStorage.getItem("ss_journey"))).not.toBeNull();

  /** Click the booking button and return the URL the browser tried to open at Calendly. */
  async function book(page: Page): Promise<string> {
    const before = asked.length;
    await bookingLink(page).click();
    await expect.poll(() => asked.length).toBe(before + 1);
    for (const other of page.context().pages()) if (other !== page) await other.close(); // the aborted new tab
    return asked[before];
  }

  const query = (url: string) => [...new URL(url).searchParams.entries()];
  const withoutQuery = (url: string) => new URL(url).origin + new URL(url).pathname;

  test("tagged landing, in-site navigation, then a booking click: exactly the five UTM tags", async ({ page }) => {
    await page.goto(
      "/?utm_source=linkedin&utm_medium=social&utm_campaign=spring+launch&utm_content=post_1&utm_term=ux+agency" +
        "&utm_id=77&fbclid=FB123&ref=partner&email=a%40b.com&gclid=SECRETCLICKID",
    );
    await hydrated(page);

    // An in-site link: the App Router swaps the page without a reload, and the tags leave the URL.
    await page.evaluate(() => ((window as unknown as { __sameDocument?: boolean }).__sameDocument = true));
    await page.getByRole("link", { name: "See all work" }).click();
    await expect(page).toHaveURL(/\/work$/);
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
    await toIntro(page);

    // Until it is used, the link is exactly what the page's HTML says.
    await expect(bookingLink(page)).toHaveAttribute("href", PLAIN);

    const url = await book(page);
    expect(withoutQuery(url)).toBe(PLAIN);
    expect(query(url)).toEqual([
      ["utm_source", "linkedin"],
      ["utm_medium", "social"],
      ["utm_campaign", "spring launch"],
      ["utm_content", "post_1"],
      ["utm_term", "ux agency"],
    ]);
    for (const leak of ["SECRETCLICKID", "gclid", "fbclid", "FB123", "partner", "utm_id", "email", "a%40b.com"]) {
      expect(url).not.toContain(leak);
    }
  });

  test("tags, click IDs and the referring page are never written to the device", async ({ page, context }) => {
    await page.goto("/?utm_source=linkedin&utm_medium=social&utm_campaign=MARKERCAMPAIGN&gclid=SECRETCLICKID", {
      referer: "https://www.linkedin.com/feed/update/MARKERPOST?trk=MARKERTOKEN",
    });
    await hydrated(page);
    await page.getByRole("link", { name: "See all work" }).click();
    await expect(page).toHaveURL(/\/work$/);
    await toIntro(page);
    expect(await book(page)).toContain("utm_campaign=MARKERCAMPAIGN"); // the tags were held, in memory

    // PostHog (when a project token is configured) keeps its own storage under ph_ / __ph keys.
    // That is its own product's persistence, governed by the opt-out, and not what this checks.
    const ours = (key: string) => !/^(ph_|__ph)/.test(key);
    const stored = await page.evaluate(() => ({
      local: Object.entries(window.localStorage),
      session: Object.entries(window.sessionStorage),
    }));
    const device = {
      local: stored.local.filter(([key]) => ours(key)),
      session: stored.session.filter(([key]) => ours(key)),
    };
    const cookies = (await context.cookies()).filter((cookie) => ours(cookie.name));
    const everything = JSON.stringify({ device, cookies });
    for (const leak of ["MARKERCAMPAIGN", "MARKERPOST", "MARKERTOKEN", "SECRETCLICKID", "utm_source", "gclid", "linkedin"]) {
      expect(everything).not.toContain(leak);
    }

    // The journey buffer is the only thing this feature stores, and it holds events only.
    const journey = JSON.parse(device.session.find(([key]) => key === "ss_journey")![1]);
    expect(Object.keys(journey).sort()).toEqual(["events", "v"]);
    for (const e of journey.events) expect(Object.keys(e).sort()).toEqual(e.t === "page" ? ["at", "p", "t"] : ["at", "l", "t"]);
    expect(journey.events.filter((e: { t: string }) => e.t === "page").map((e: { p: string }) => e.p)).toEqual(["/", "/work", "/intro"]);
    expect(device.local.map(([key]) => key).filter((key) => /utm|attribution|first|referr|landing/i.test(key))).toEqual([]);
  });

  for (const key of CLICK_IDS) {
    test(`a ${key}-only visit books as google / cpc and the click ID is never forwarded`, async ({ page }) => {
      await page.goto(`/?${key}=SECRETCLICKID_${key}`);
      await hydrated(page);
      await toIntro(page);
      const url = await book(page);
      expect(withoutQuery(url)).toBe(PLAIN);
      expect(query(url)).toEqual([
        ["utm_source", "google"],
        ["utm_medium", "cpc"],
      ]);
      expect(url).not.toContain("SECRETCLICKID");
      expect(url).not.toContain(key);
      // Nor is it left anywhere on the link itself.
      expect(await bookingLink(page).evaluate((a) => a.outerHTML)).not.toContain("SECRETCLICKID");
    });
  }

  test("all three click IDs beside real tags: the tags go, the click IDs do not", async ({ page }) => {
    await page.goto("/?gclid=SECRETCLICKID_a&gbraid=SECRETCLICKID_b&wbraid=SECRETCLICKID_c&utm_campaign=c1&utm_term=ux");
    await hydrated(page);
    await toIntro(page);
    const url = await book(page);
    expect(query(url)).toEqual([
      ["utm_source", "google"],
      ["utm_medium", "cpc"],
      ["utm_campaign", "c1"],
      ["utm_term", "ux"],
    ]);
    for (const leak of ["SECRETCLICKID", ...CLICK_IDS]) expect(url).not.toContain(leak);
  });

  test("an untagged visitor gets exactly the plain link", async ({ page }) => {
    await page.goto("/?ref=partner&fbclid=FB123"); // query keys that are not campaign tags
    await hydrated(page);
    await toIntro(page);
    expect(await book(page)).toBe(PLAIN);
    await expect(bookingLink(page)).toHaveAttribute("href", PLAIN);
    await expect(bookingLink(page)).not.toHaveAttribute("data-booking-href");
  });

  test("opting out restores a link that was already tagged, and later clicks stay plain", async ({ page }) => {
    await page.goto("/?utm_source=newsletter&utm_medium=email");
    await hydrated(page);
    await toIntro(page);

    // First click: tagged, and the link keeps the tags and remembers its plain URL.
    expect(await book(page)).toBe(`${PLAIN}?utm_source=newsletter&utm_medium=email`);
    await expect(bookingLink(page)).toHaveAttribute("href", `${PLAIN}?utm_source=newsletter&utm_medium=email`);
    await expect(bookingLink(page)).toHaveAttribute("data-booking-href", PLAIN);

    // "Your privacy choices": the link is put back at once, before any further click.
    await page.getByRole("button", { name: "Your privacy choices" }).click();
    await expect(page.getByText("Tracking off on this device")).toBeVisible();
    await expect(bookingLink(page)).toHaveAttribute("href", PLAIN);
    await expect(bookingLink(page)).not.toHaveAttribute("data-booking-href");

    expect(await book(page)).toBe(PLAIN);
    await expect(bookingLink(page)).toHaveAttribute("href", PLAIN);
  });

  test("a visitor who opted out earlier gets the plain link even on a tagged landing", async ({ page }) => {
    await page.goto("/work");
    await page.getByRole("button", { name: "Your privacy choices" }).click();
    await expect(page.getByText("Tracking off on this device")).toBeVisible();

    await page.goto("/?utm_source=newsletter&utm_medium=email&gclid=SECRETCLICKID");
    await expect(page.getByText("Tracking off on this device")).toBeVisible(); // hydrated, choice re-read
    await toIntro(page);
    expect(await book(page)).toBe(PLAIN);
    await expect(bookingLink(page)).toHaveAttribute("href", PLAIN);
    await expect(bookingLink(page)).not.toHaveAttribute("data-booking-href");
  });
});
