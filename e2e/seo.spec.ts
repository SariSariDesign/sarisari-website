import { expect, test, type APIRequestContext } from "@playwright/test";

/**
 * SEO/AEO checks against the served HTML: canonical tags, JSON-LD and /llms.txt.
 * Plain HTTP requests (no browser needed), so they run once, on chromium.
 */
test.skip(({ browserName, isMobile }) => browserName !== "chromium" || isMobile, "HTTP-only checks; one project is enough");

const SITE = "https://www.sarisari.design";

async function sitemapUrls(request: APIRequestContext): Promise<string[]> {
  const xml = await (await request.get("/sitemap.xml")).text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

const canonicals = (html: string) =>
  [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);

const jsonLd = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);

type Node = { "@type": string; itemListElement?: { item?: string }[] };

test("every sitemap page has one canonical on the www host and parseable JSON-LD with a matching breadcrumb", async ({
  request,
}) => {
  const urls = await sitemapUrls(request);
  expect(urls.length).toBeGreaterThanOrEqual(13);
  for (const url of urls) {
    expect(url.startsWith(SITE), url).toBe(true);
    const path = url.slice(SITE.length) || "/";
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    const html = await res.text();

    expect(canonicals(html), path).toEqual([url]);
    expect(html, path).not.toMatch(/<meta name="robots" content="[^"]*noindex/);

    const scripts = jsonLd(html);
    expect(scripts, path).toHaveLength(1);
    const graph = JSON.parse(scripts[0]) as { "@context": string; "@graph": Node[] };
    expect(graph["@context"]).toBe("https://schema.org");
    const types = graph["@graph"].map((n) => n["@type"]);
    for (const required of ["Organization", "WebSite", "BreadcrumbList"]) expect(types, path).toContain(required);
    expect(types.some((t) => ["WebPage", "CollectionPage", "ContactPage"].includes(t)), path).toBe(true);

    const crumbs = graph["@graph"].find((n) => n["@type"] === "BreadcrumbList")?.itemListElement ?? [];
    expect(crumbs[0]?.item, path).toBe(SITE);
    expect(crumbs.at(-1)?.item, path).toBe(url);
    expect(crumbs.length, path).toBe(path === "/" ? 1 : path.split("/").length);
  }
});

test("/llms.txt is plain text and lists every sitemap page and nothing robots.txt disallows", async ({ request }) => {
  const res = await request.get("/llms.txt");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/^text\/plain/);
  const body = await res.text();
  expect(body.startsWith("# Sari Sari Design\n\n> ")).toBe(true);

  const linked = [...body.matchAll(/\]\((https:\/\/www\.sarisari\.design[^)]*)\)/g)].map((m) => m[1]);
  expect([...linked].sort()).toEqual((await sitemapUrls(request)).sort());

  const robots = await (await request.get("/robots.txt")).text();
  const disallow = [...robots.matchAll(/^Disallow:\s*(\S+)/gim)].map((m) => m[1]);
  expect(disallow).toEqual(["/api/", "/s/", "/thank-you/"]);
  for (const url of linked) {
    for (const prefix of disallow) expect(`${new URL(url).pathname}/`.startsWith(prefix), url).toBe(false);
  }
});

test("pages kept out of search stay that way: noindex, no JSON-LD, no new canonical", async ({ request }) => {
  const start = await (await request.get("/start")).text();
  expect(start).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  expect(jsonLd(start)).toHaveLength(0);
  expect(canonicals(start)).toEqual([`${SITE}/start`]); // as before this change; see the PR question

  const thanks = await (await request.get("/thank-you/call")).text();
  expect(thanks).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  expect(jsonLd(thanks)).toHaveLength(0);
  expect(canonicals(thanks)).toHaveLength(0);
});
