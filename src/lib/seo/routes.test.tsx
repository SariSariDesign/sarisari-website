/// <reference types="vite/client" />
import type { Metadata } from "next";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { absoluteUrl, breadcrumbTrail, getRoute, indexableRoutes, SITE_URL, type SiteRoute } from "./routes";
import type { ArticleNode, BreadcrumbListNode, FaqPageNode, GraphNode, JsonLdGraph, OfferNode, ServiceNode } from "./schema";

/**
 * Walks every page file in src/app. Each indexable page (the sitemap's list) must carry
 * exactly one canonical, pointing at its own www URL, and one parseable JSON-LD script
 * whose breadcrumb matches its path and whose claims are visible in the page's text.
 * Every other page must be on the not-indexed list below and stay noindex, with no JSON-LD.
 */

type Params = Record<string, string>;
type PageModule = {
  default: (props: { params: Promise<Params> }) => ReactElement | Promise<ReactElement>;
  metadata?: Metadata;
  generateMetadata?: (props: { params: Promise<Params> }) => Promise<Metadata>;
};

const pageFiles = import.meta.glob<PageModule>("/src/app/**/page.tsx");
const pageSources = import.meta.glob<string>("/src/app/**/page.tsx", { query: "?raw", import: "default" });

/** "/src/app/work/[slug]/page.tsx" → "/work/[slug]"; "/src/app/page.tsx" → "/". */
const patternOf = (file: string) => file.replace(/^\/src\/app/, "").replace(/\/page\.tsx$/, "") || "/";
const patterns = Object.keys(pageFiles).map((file) => ({ file, pattern: patternOf(file) }));

/** The page file that serves a path, with the params its dynamic segments resolve to. */
function findPage(path: string): { file: string; params: Params } {
  for (const { file, pattern } of patterns) {
    const names: string[] = [];
    const re = new RegExp(`^${pattern.replace(/\[([^\]]+)\]/g, (_, n: string) => (names.push(n), "([^/]+)"))}$`);
    const m = re.exec(path);
    if (m) return { file, params: Object.fromEntries(names.map((n, i) => [n, m[i + 1]])) };
  }
  throw new Error(`no page file serves ${path}`);
}

async function load(path: string) {
  const { file, params } = findPage(path);
  const mod = await pageFiles[file]();
  const props = { params: Promise.resolve(params) };
  const metadata = mod.metadata ?? (await mod.generateMetadata?.(props)) ?? {};
  return { mod, props, metadata };
}

/** Pages that must stay out of search, with a sample path each. Their indexing is not this module's to change. */
const NOT_INDEXED: Record<string, { sample: string; canonical: string | undefined; renders: boolean }> = {
  // Google Ads landing page. It has carried a canonical alongside noindex since before this module.
  "/start": { sample: "/start", canonical: "/start", renders: true },
  // Reads a report from the store, so it can't be rendered here; its source is checked instead.
  "/s/[slug]": { sample: "/s/example", canonical: undefined, renders: false },
  "/thank-you/[offer]": { sample: "/thank-you/call", canonical: undefined, renders: true },
};

/** Visible text of rendered HTML: scripts and styles removed, whitespace collapsed. */
function visibleText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style").forEach((el) => el.remove());
  return (doc.body.textContent ?? "").replace(/\s+/g, " ");
}
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

const jsonLdScripts = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);

const ofType = <T extends GraphNode>(graph: JsonLdGraph, type: T["@type"]) =>
  graph["@graph"].filter((n): n is T => n["@type"] === type);

const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;

describe("sitemap", () => {
  const urls = sitemap().map((entry) => entry.url);

  it("lists exactly the indexable routes, in order", () => {
    expect(urls).toEqual(indexableRoutes.map((r) => absoluteUrl(r.path)));
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("still lists the pages it listed before the route list existed", () => {
    expect(indexableRoutes.slice(0, 10).map((r) => r.path)).toEqual([
      "/",
      "/services",
      "/services/retainers",
      "/services/activation-diagnostic",
      "/work",
      "/scorecard-preview",
      "/contact",
      "/intro",
      "/privacy",
      "/terms",
    ]);
    expect(indexableRoutes.slice(10).every((r) => r.kind === "case-study")).toBe(true);
  });

  it("uses https www URLs with no trailing slash, query or fragment", () => {
    for (const url of urls) {
      expect(url).toMatch(/^https:\/\/www\.sarisari\.design(\/[a-z0-9-]+)*$/);
    }
  });

  it("lists nothing robots.txt disallows", () => {
    const rules = robots().rules;
    const disallow = (Array.isArray(rules) ? rules : [rules]).flatMap((r) => r.disallow ?? []);
    expect(disallow).toEqual(["/api/", "/s/", "/thank-you/"]); // robots.txt itself is unchanged
    for (const r of indexableRoutes) {
      for (const prefix of disallow) expect(`${r.path}/`.startsWith(prefix), `${r.path} vs ${prefix}`).toBe(false);
    }
  });
});

describe("every page file is accounted for", () => {
  it.each(patterns.map((p) => [p.pattern] as const))("%s is either indexable or explicitly not indexed", (pattern) => {
    const dynamic = pattern.includes("[");
    const indexable = dynamic
      ? indexableRoutes.some((r) => findPage(r.path).file === `/src/app${pattern}/page.tsx`)
      : getRoute(pattern) !== undefined;
    expect(indexable !== pattern in NOT_INDEXED, `${pattern}: add it to lib/seo/routes.ts or to NOT_INDEXED`).toBe(true);
  });

  it("every indexable route has a page file", () => {
    for (const r of indexableRoutes) expect(() => findPage(r.path), r.path).not.toThrow();
  });
});

describe.each(indexableRoutes.map((r) => [r.path, r] as const))("indexable page %s", (path, route: SiteRoute) => {
  it("has one canonical, equal to its own absolute www URL", async () => {
    const { metadata } = await load(path);
    const canonical = metadata.alternates?.canonical;
    expect(canonical).toBe(route.path);
    // Next resolves it against the layout's metadataBase; the homepage loses its trailing slash.
    const resolved = new URL(canonical as string, SITE_URL).toString().replace(/\/$/, "");
    expect(resolved).toBe(absoluteUrl(route.path));
    expect(resolved).not.toMatch(/[?#]/);
  });

  it("is indexable and carries the route's title and description", async () => {
    const { metadata } = await load(path);
    expect(metadata.robots).toBeUndefined();
    // The homepage keeps the layout's default title/description; legal pages inherit the description.
    expect(metadata.title).toBe(route.kind === "home" ? undefined : route.title);
    expect(metadata.description).toBe(route.kind === "home" || route.kind === "legal" ? undefined : route.description);
  });

  it("renders exactly one JSON-LD script that parses, with a breadcrumb matching the path", async () => {
    const { mod, props } = await load(path);
    const html = renderToStaticMarkup(await mod.default(props));
    const scripts = jsonLdScripts(html);
    expect(scripts).toHaveLength(1);
    const graph = JSON.parse(scripts[0]) as JsonLdGraph;
    expect(graph["@context"]).toBe("https://schema.org");

    // Expected trail, worked out from the URL alone: every prefix of the path that is itself a page.
    const segments = route.path.split("/").filter(Boolean);
    const prefixes = ["/", ...segments.map((_, i) => `/${segments.slice(0, i + 1).join("/")}`)];
    const expected = prefixes.filter((p) => getRoute(p)).map(absoluteUrl);
    const [crumbs] = ofType<BreadcrumbListNode>(graph, "BreadcrumbList");
    expect(crumbs.itemListElement.map((i) => i.item)).toEqual(expected);
    expect(crumbs.itemListElement.map((i) => i.name)).toEqual(breadcrumbTrail(route).map((r) => r.label));
    expect(crumbs.itemListElement.at(-1)?.item).toBe(absoluteUrl(route.path));
  });

  it("only marks up what the page shows: FAQ text, offer names and prices, headline", async () => {
    const { mod, props } = await load(path);
    const html = renderToStaticMarkup(await mod.default(props));
    const text = visibleText(html);
    const graph = JSON.parse(jsonLdScripts(html)[0]) as JsonLdGraph;

    for (const faq of ofType<FaqPageNode>(graph, "FAQPage")) {
      expect(faq.mainEntity.length).toBeGreaterThan(0);
      for (const q of faq.mainEntity) {
        expect(text, q.name).toContain(squash(q.name));
        expect(text, q.name).toContain(squash(q.acceptedAnswer.text));
      }
    }
    for (const service of ofType<ServiceNode>(graph, "Service")) {
      expect(text, service.name).toContain(service.name);
      if (service.description) expect(text, service.name).toContain(squash(service.description));
      if (!service.offers) continue;
      if (!Array.isArray(service.offers)) {
        expect(text, service.name).toContain(`From ${dollars(service.offers.lowPrice)}`);
        continue;
      }
      for (const offer of service.offers as OfferNode[]) {
        expect(text, offer.name).toContain(offer.name);
        const amount = offer.price ?? offer.priceSpecification?.price;
        expect(amount, offer.name).toBeTypeOf("number");
        expect(text, offer.name).toContain(dollars(amount as number));
        if (offer.priceSpecification) expect(text, offer.name).toContain("/ month");
        if (offer.description) expect(text, offer.name).toContain(squash(offer.description));
      }
    }
    for (const article of ofType<ArticleNode>(graph, "Article")) {
      expect(text).toContain(squash(article.headline));
      expect(text).toContain(squash(article.description));
      for (const image of article.image ?? []) expect(html).toContain(image.replace(SITE_URL, ""));
    }
  });
});

describe.each(Object.entries(NOT_INDEXED))("not-indexed page %s", (pattern, { sample, canonical, renders }) => {
  it("stays noindex, nofollow, with the same canonical state as before", async () => {
    const { metadata } = await load(sample);
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates?.canonical).toBe(canonical);
  });

  it("is not in the route list and renders no JSON-LD", async () => {
    expect(getRoute(sample)).toBeUndefined();
    const source = await pageSources[`/src/app${pattern}/page.tsx`]();
    expect(source).not.toMatch(/JsonLd|routeMetadata|ld\+json/);
    if (!renders) return;
    const { mod, props } = await load(sample);
    expect(jsonLdScripts(renderToStaticMarkup(await mod.default(props)))).toHaveLength(0);
  });
});
