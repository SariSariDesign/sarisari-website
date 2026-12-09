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
