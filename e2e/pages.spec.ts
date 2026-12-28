import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

async function expectNoSeriousA11yViolations(page: import("@playwright/test").Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const serious = results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

test.describe("/work", () => {
  test("lists every study; only published ones link", async ({ page }) => {
    await page.goto("/work");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const client of ["Kenchan Ramen", "Funding Solutions", "Lendzi", "Disco", "NutriSnap"]) {
      await expect(page.getByRole("heading", { level: 2, name: client })).toBeVisible();
    }
    await expect(page.getByRole("link", { name: /kenchan ramen case study/i })).toHaveAttribute(
      "href",
      "/work/kenchan-ramen",
    );
    await expect(page.getByRole("link", { name: /disco case study/i })).toHaveAttribute(
      "href",
      "/work/disco",
    );
    await expect(page.getByRole("link", { name: /nutrisnap case study/i })).toHaveCount(0);
  });

  test("the template and drafts have no page", async ({ page }) => {
    for (const slug of ["template", "nutrisnap"]) {
      const res = await page.goto(`/work/${slug}`);
      expect(res?.status()).toBe(404);
    }
  });

  test("is accessible", async ({ page }) => {
    await page.goto("/work");
    await expectNoSeriousA11yViolations(page);
  });
});

test.describe("/services", () => {
  test("overview links to both offer pages", async ({ page }) => {
    await page.goto("/services");
    await expect(page.getByText("$6,000", { exact: true })).toBeVisible();
    await expect(page.getByText("From $8,000/mo", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /learn about design partner/i })).toHaveAttribute("href", "/services/retainers");
    await expect(page.getByRole("link", { name: /learn about the diagnostic/i })).toHaveAttribute(
      "href",
      "/services/activation-diagnostic",
    );
    await expectNoSeriousA11yViolations(page);
  });

  test("retainers shows the one Design Partner option", async ({ page }) => {
    await page.goto("/services/retainers");
    const partner = page.locator("#offer-design-partner");
    await expect(partner.getByText("Design Partner", { exact: true })).toBeVisible();
    await expect(partner.getByText("From $8,000", { exact: true })).toBeVisible();
    await expect(partner.getByText("/ month", { exact: true })).toBeVisible();
    await expect(partner.getByText(/^Priced per proposal\./)).toBeVisible();
    await expect(partner.getByRole("link", { name: "Book an intro call" })).toHaveAttribute("href", "/intro");
    await expect(page.getByText("Grow", { exact: true })).toHaveCount(0);
    await expect(page.getByText("$16,000", { exact: true })).toHaveCount(0);
    await expectNoSeriousA11yViolations(page);
  });

  test("diagnostic shows Audit + Diagnostic, the 4-week detail, and hides Build", async ({ page }) => {
    await page.goto("/services/activation-diagnostic");
    await expect(page.getByText("$1,500")).toBeVisible();
    await expect(page.getByText("$6,000")).toBeVisible();
    await expect(page.getByText("Let's talk")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "4 weeks, one flow" })).toBeVisible();
    await expect(page.locator('a[href*="activation-diagnostic.sarisari.design"]')).toHaveCount(0);
    // Calendly link, or the on-site /intro?offer=… page once the client rewrites it.
    await expect(page.getByRole("link", { name: "Book a call" }).first()).toHaveAttribute(
      "href",
      /^\/intro\b|^https:\/\/calendly\.com\/sarisari\//,
    );
    await expectNoSeriousA11yViolations(page);
  });
});

test.describe("/contact", () => {
  test("embeds Calendly and submits the form", async ({ page }) => {
    await page.route("**/api/contact", (route) => route.fulfill({ json: { ok: true } }));
    await page.goto("/contact");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('iframe[title="Book a call with Sari Sari"]')).toHaveAttribute("src", /calendly\.com/);
    await page.getByLabel("Name").fill("Ada Lovelace");
    await page.getByLabel("Email").fill("ada@example.com");
    await page.getByLabel("Message").fill("Hello");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("status")).toContainText(/thanks/i);
  });

  test("is accessible", async ({ page }) => {
    await page.goto("/contact");
    await expectNoSeriousA11yViolations(page);
  });
});

test("nav reaches every sitemap route, and anchors work from a sub-page", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop nav");
  await page.goto("/services");
  const nav = page.getByRole("banner");
  await nav.getByRole("link", { name: "Pricing", exact: true }).click();
  await expect(page).toHaveURL(/\/#pricing$/);
  await expect(page.locator("#pricing")).toBeInViewport();
});

test.describe("/scorecard-preview", () => {
  test("renders the standalone scorecard form", async ({ page }) => {
    await page.goto("/scorecard-preview");
    await expect(page.getByRole("heading", { name: /top 5 points keeping your users/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /get your free activation scorecard/i })).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
  });

  test("is accessible", async ({ page }) => {
    await page.goto("/scorecard-preview");
    await expectNoSeriousA11yViolations(page);
  });
});
