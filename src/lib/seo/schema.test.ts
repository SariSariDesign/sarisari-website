import { describe, expect, it } from "vitest";
import { publishedCaseStudies } from "@/content/case-studies";
import { about, diagnostic, faq, retainers, services, servicesPage } from "@/content/site";
import { absoluteUrl, getRoute, indexableRoutes, SITE_NAME, SITE_URL, type SiteRoute } from "./routes";
import {
  breadcrumbList,
  caseStudyArticle,
  faqPage,
  isPlaceholder,
  organization,
  pageGraph,
  parsePrice,
  serializeJsonLd,
  serviceWithOffers,
  webPage,
  website,
  type ArticleNode,
  type FaqPageNode,
  type GraphNode,
  type ItemListNode,
  type OfferNode,
  type ServiceNode,
} from "./schema";

const route = (path: string): SiteRoute => {
  const r = getRoute(path);
  if (!r) throw new Error(`test setup: ${path} is not an indexable route`);
  return r;
};

const nodesOfType = <T extends GraphNode>(path: string, type: T["@type"]): T[] =>
  pageGraph(path)["@graph"].filter((n): n is T => n["@type"] === type);

/** Every string in a JSON value, with the key path that leads to it. */
function strings(value: unknown, path = "$"): { path: string; key: string; value: string }[] {
  if (typeof value === "string") return [{ path, key: path.split(".").pop()!.replace(/\[\d+\]$/, ""), value }];
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => strings(v, `${path}.${k}`));
  return [];
}

/** Every key used anywhere in a JSON value. */
function keys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keys);
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => [k, ...keys(v)]);
  return [];
}

/** Keys whose value must be a URL on our own canonical host. */
const OWN_URL_KEYS = ["@id", "url", "item", "image"];

/**
 * Facts the site doesn't state, so the markup must not either. If one is added to the site's
 * content later (say, a logo file that meets Google's size rule), source it from there and
 * take it off this list.
 */
const NOT_ON_THE_SITE = [
  "address",
  "telephone",
  "foundingDate",
  "aggregateRating",
  "review",
  "award",
  "logo",
  "numberOfEmployees",
  "datePublished",
  "dateModified",
];

describe("parsePrice", () => {
  it("reads an exact displayed price", () => {
    expect(parsePrice("$1,500")).toEqual({ amount: 1500, from: false, monthly: false });
    expect(parsePrice("$16,000")).toEqual({ amount: 16000, from: false, monthly: false });
    expect(parsePrice("$0")).toEqual({ amount: 0, from: false, monthly: false });
  });

  it("treats 'From $X' and '$X+' as a lower bound", () => {
    expect(parsePrice("From $1,500")).toEqual({ amount: 1500, from: true, monthly: false });
    expect(parsePrice("$8,000+")).toEqual({ amount: 8000, from: true, monthly: false });
  });

  it("reads a '/mo' or '/ month' suffix as a monthly figure, in every wording the site uses", () => {
    expect(parsePrice("From $8,000/mo")).toEqual({ amount: 8000, from: true, monthly: true }); // /services card
    expect(parsePrice("$8,000 / month")).toEqual({ amount: 8000, from: false, monthly: true });
    expect(parsePrice("$8,000/month")).toEqual({ amount: 8000, from: false, monthly: true });
    expect(parsePrice("$16,000/mo")).toEqual({ amount: 16000, from: false, monthly: true });
    expect(parsePrice("$8,000+ / mo")).toEqual({ amount: 8000, from: true, monthly: true });
  });

  it("returns null for anything that isn't a real figure", () => {
    for (const s of ["Let's talk", "Starting at $8,000", "⚠️ $X,000", "From ⚠️ $X,000/mo", "", "$1,5000", "1500", "$1,500/yr", "$8,000 per month"]) {
      expect(parsePrice(s), s).toBeNull();
    }
  });
});

describe("isPlaceholder", () => {
  it("flags draft markers, stand-in prices and blanks, and passes real copy", () => {
    for (const s of ["⚠️ Feature one", "⚠️ $X,000", "From $X,000", "", "   ", "TBD", "Lorem ipsum dolor"]) {
      expect(isPlaceholder(s), s).toBe(true);
    }
    for (const s of ["Scale", "$16,000", "Design, research and code under one roof."]) {
      expect(isPlaceholder(s), s).toBe(false);
    }
  });
});

describe("Organization", () => {
  const org = organization();

  it("has the required name and url, on the www host", () => {
    expect(org["@type"]).toBe("Organization");
    expect(org.name).toBe(SITE_NAME);
    expect(org.url).toBe(SITE_URL);
    expect(org["@id"]).toBe(`${SITE_URL}/#organization`);
  });

  it("names only the people the About section names, with their on-site roles", () => {
    expect(org.founder).toEqual(
      about.members.map((m) => ({ "@type": "Person", name: m.name, jobTitle: m.role })),
    );
  });

  it("links only the profile in the footer", () => {
    expect(org.sameAs).toHaveLength(1);
    expect(org.sameAs?.[0]).toMatch(/^https:\/\/www\.linkedin\.com\/company\//);
  });
});

describe("WebSite", () => {
  it("has the required name and url and points at the Organization as publisher", () => {
    const site = website();
    expect(site).toMatchObject({ "@type": "WebSite", name: SITE_NAME, url: SITE_URL });
    expect(site.publisher).toEqual({ "@id": organization()["@id"] });
  });
});

describe("WebPage", () => {
  it("carries the page's own url, name and description and links to site and breadcrumb", () => {
    const r = route("/services");
    const page = webPage(r);
    expect(page).toMatchObject({
      "@type": "WebPage",
      url: `${SITE_URL}/services`,
      name: r.title,
      description: r.description,
      isPartOf: { "@id": website()["@id"] },
      breadcrumb: { "@id": breadcrumbList(r)["@id"] },
    });
  });

  it("uses the more specific page type where one fits", () => {
    expect(webPage(route("/work"))["@type"]).toBe("CollectionPage");
    expect(webPage(route("/contact"))["@type"]).toBe("ContactPage");
  });

  it("leaves the description out when the page has none, instead of an empty string", () => {
    expect(webPage(route("/privacy"))).not.toHaveProperty("description");
  });
});

describe("BreadcrumbList", () => {
  it("is just Home on the homepage", () => {
    expect(breadcrumbList(route("/")).itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
    ]);
  });

  it("follows the URL down to the page", () => {
    expect(breadcrumbList(route("/services/retainers")).itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Services", item: `${SITE_URL}/services` },
      { "@type": "ListItem", position: 3, name: "Retainers", item: `${SITE_URL}/services/retainers` },
    ]);
  });

  it("names a case study by its client", () => {
    const study = publishedCaseStudies[0];
    const items = breadcrumbList(route(`/work/${study.slug}`)).itemListElement;
    expect(items.map((i) => i.name)).toEqual(["Home", "Work", study.client]);
    expect(items.at(-1)?.item).toBe(`${SITE_URL}/work/${study.slug}`);
  });
});

describe("Service + Offer", () => {
  const r = route("/services/retainers");
  const tier = (over: Partial<Parameters<typeof serviceWithOffers>[1][number]>) => ({
    name: "Scale",
    description: "A team.",
    price: "$16,000",
    url: `${SITE_URL}/services/retainers#offer-scale`,
    ...over,
  });

  it("has the required name and provider", () => {
    const service = serviceWithOffers(r, []);
    expect(service).toMatchObject({ "@type": "Service", name: r.label, provider: { "@id": organization()["@id"] } });
    expect(service).not.toHaveProperty("offers");
  });

  it("gives a one-off price as price + currency", () => {
    expect(serviceWithOffers(r, [tier({ name: "Audit", price: "$1,500" })]).offers).toEqual([
      { "@type": "Offer", name: "Audit", description: "A team.", url: tier({}).url, price: 1500, priceCurrency: "USD" },
    ]);
  });

  it("gives a monthly price as a per-month price, never as a one-off", () => {
    const [offer] = serviceWithOffers(r, [tier({ period: "/ month" })]).offers as OfferNode[];
    expect(offer).not.toHaveProperty("price");
    expect(offer.priceSpecification).toEqual({
      "@type": "UnitPriceSpecification",
      price: 16000,
      priceCurrency: "USD",
      unitCode: "MON",
      unitText: "month",
    });
  });

  it("emits no offer for a placeholder, a range, 'Let's talk' or a period it doesn't know", () => {
    const service = serviceWithOffers(r, [
      tier({ name: "Grow", price: "⚠️ $X,000", period: "/ month" }),
      tier({ name: "Build", price: "Let's talk" }),
      tier({ name: "Design+", price: "$8,000+", period: "/ month" }),
      tier({ name: "Yearly", price: "$90,000", period: "/ year" }),
      tier({ name: "⚠️ Draft tier", price: "$5,000" }),
    ]);
    expect(service).not.toHaveProperty("offers");
  });

  it("reads the monthly unit from the price itself when the card has no period", () => {
    const [offer] = serviceWithOffers(r, [tier({ name: "Grow", price: "$8,000/mo", period: undefined })]).offers as OfferNode[];
    expect(offer).not.toHaveProperty("price");
    expect(offer.priceSpecification).toEqual({
      "@type": "UnitPriceSpecification",
      price: 8000,
      priceCurrency: "USD",
      unitCode: "MON",
      unitText: "month",
    });
  });

  it("drops a placeholder description but keeps the offer", () => {
    const [offer] = serviceWithOffers(r, [tier({ description: "⚠️ drafted" })]).offers as OfferNode[];
    expect(offer).not.toHaveProperty("description");
    expect(offer.price).toBe(16000);
  });
});

describe("service pages use the prices their page shows", () => {
  it("/services/retainers: one offer per tier with a real monthly price", () => {
    const [service] = nodesOfType<ServiceNode>("/services/retainers", "Service");
    const priced = retainers.tiers.filter((t) => parsePrice(t.price)?.from === false);
    const offers = (service.offers ?? []) as OfferNode[];
    expect(offers.map((o) => o.name)).toEqual(priced.map((t) => t.name));
    for (const [i, t] of priced.entries()) {
      expect(offers[i].priceSpecification?.price).toBe(parsePrice(t.price)?.amount);
    }
  });

  it("/services/activation-diagnostic: one offer per tier, at the tier's price", () => {
    const [service] = nodesOfType<ServiceNode>("/services/activation-diagnostic", "Service");
    const offers = (service.offers ?? []) as OfferNode[];
    expect(offers.map((o) => [o.name, o.price])).toEqual(
      diagnostic.tiers.map((t) => [t.name, parsePrice(t.price)?.amount]),
    );
    expect(offers.every((o) => o.priceCurrency === "USD")).toBe(true);
  });

  it("/services: lists the six services in order, each with its on-page description", () => {
    const [list] = nodesOfType<ItemListNode>("/services", "ItemList");
    expect(list.itemListElement.map((li) => ("item" in li ? [li.position, li.item.name, li.item.description] : null))).toEqual(
      services.cards.map((c, i) => [i + 1, c.title, c.body]),
    );
  });

  it("/services: each offer card is the same entity as its own service page, priced only when the card shows a figure", () => {
    const cards = nodesOfType<ServiceNode>("/services", "Service");
    expect(cards.map((c) => c.name)).toEqual(servicesPage.offers.map((o) => o.name));
    for (const [i, card] of cards.entries()) {
      const shown = servicesPage.offers[i];
      expect(card["@id"]).toBe(`${absoluteUrl(shown.cta.href)}#service`);
      const price = parsePrice(shown.price);
      if (!price) expect(card, shown.name).not.toHaveProperty("offers");
      else if (price.from) expect(card.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: price.amount });
      else expect(card.offers).toMatchObject([{ "@type": "Offer", price: price.amount }]);
    }
  });

  it("/services: the Design Partner card 'From $8,000/mo' is a monthly lower bound in the markup", () => {
    const shown = servicesPage.offers.find((o) => o.name === "Design Partner");
    expect(shown?.price).toBe("From $8,000/mo"); // the copy the page shows (PR #41)
    const card = nodesOfType<ServiceNode>("/services", "Service").find((c) => c.name === "Design Partner");
    expect(card?.offers).toEqual({
      "@type": "AggregateOffer",
      lowPrice: 8000,
      priceCurrency: "USD",
      url: absoluteUrl("/services/retainers"),
      priceSpecification: { "@type": "UnitPriceSpecification", price: 8000, priceCurrency: "USD", unitCode: "MON", unitText: "month" },
    });
  });
});

describe("case study Article", () => {
  it.each(publishedCaseStudies.map((c) => [c.slug, c] as const))("%s: headline, description and image come from the study", (slug, study) => {
    const [article] = nodesOfType<ArticleNode>(`/work/${slug}`, "Article");
    expect(article.headline).toBe(study.page?.title);
    expect(article.description).toBe(study.page?.intro);
    expect(article.headline.length).toBeLessThanOrEqual(110); // Google's headline guidance
    expect(article.image).toEqual(study.page?.heroImage ? [`${SITE_URL}${study.page.heroImage}`] : undefined);
    expect(article.publisher).toEqual({ "@id": organization()["@id"] });
    expect(article.mainEntityOfPage).toEqual({ "@id": `${SITE_URL}/work/${slug}#webpage` });
  });

  it("leaves out the image and tags a draft study doesn't have, and returns nothing without a page", () => {
    const [study] = publishedCaseStudies;
    const r = route(`/work/${study.slug}`);
    const bare = caseStudyArticle(r, { ...study, page: { ...study.page!, heroImage: null, tags: ["⚠️ Strategy"] } });
    expect(bare).not.toHaveProperty("image");
    expect(bare).not.toHaveProperty("keywords");
    expect(caseStudyArticle(r, { ...study, page: undefined })).toBeNull();
  });
});

describe("FAQPage", () => {
  it("has a Question with an accepted Answer for each item, word for word", () => {
    const node = faqPage(route("/"), [{ q: "Q?", a: "A." }]);
    expect(node.mainEntity).toEqual([
      { "@type": "Question", name: "Q?", acceptedAnswer: { "@type": "Answer", text: "A." } },
    ]);
  });

  it("is only on the pages that show an FAQ: the homepage (all questions) and /services (its subset)", () => {
    const withFaq = indexableRoutes.filter((r) => nodesOfType<FaqPageNode>(r.path, "FAQPage").length > 0);
    expect(withFaq.map((r) => r.path)).toEqual(["/", "/services"]);
    expect(nodesOfType<FaqPageNode>("/", "FAQPage")[0].mainEntity.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(
      faq.items.map((f) => [f.q, f.a]),
    );
    const shownOnServices = servicesPage.faqItems();
    expect(nodesOfType<FaqPageNode>("/services", "FAQPage")[0].mainEntity.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(
      shownOnServices.map((f) => [f.label, f.body]),
    );
    expect(shownOnServices).toHaveLength(servicesPage.faqQuestions.length);
  });
});

describe.each(indexableRoutes.map((r) => [r.path, r] as const))("pageGraph(%s)", (path, r) => {
  const graph = pageGraph(path);
  const all = strings(graph);

  it("is one schema.org graph with Organization, WebSite, WebPage and BreadcrumbList", () => {
    expect(graph["@context"]).toBe("https://schema.org");
    const types = graph["@graph"].map((n) => n["@type"]);
    expect(types.filter((t) => t === "Organization")).toHaveLength(1);
    expect(types.filter((t) => t === "WebSite")).toHaveLength(1);
    expect(types.filter((t) => ["WebPage", "CollectionPage", "ContactPage"].includes(t))).toHaveLength(1);
    expect(types.filter((t) => t === "BreadcrumbList")).toHaveLength(1);
  });

  it("serialises to valid JSON that survives a round trip", () => {
    expect(JSON.parse(serializeJsonLd(graph))).toEqual(graph);
  });

  it("has no empty, placeholder, null or undefined values", () => {
    expect(all.length).toBeGreaterThan(10);
    for (const s of all) expect(isPlaceholder(s.value), `${s.path} = "${s.value}"`).toBe(false);
    expect(JSON.stringify(graph)).not.toMatch(/:null|undefined|\[\]|\{\}/);
  });

  it("uses absolute https URLs on the www host for everything that points at our site", () => {
    const own = all.filter((s) => OWN_URL_KEYS.includes(s.key));
    expect(own.length).toBeGreaterThan(4);
    for (const s of own) expect(s.value, s.path).toMatch(/^https:\/\/www\.sarisari\.design(\/|#|$)/);
    for (const s of all) expect(s.value, s.path).not.toMatch(/^http:\/\/|^\/[a-z]|localhost|vercel\.app/);
  });

  it("states nothing the site doesn't (no address, phone, ratings, dates, logo…)", () => {
    const used = new Set(keys(graph));
    for (const k of NOT_ON_THE_SITE) expect(used.has(k), k).toBe(false);
  });

  it("gives every node a unique @id, and every reference points at a node in the graph", () => {
    const ids = graph["@graph"].flatMap((n) => ("@id" in n && n["@id"] ? [n["@id"]] : []));
    expect(new Set(ids).size).toBe(ids.length);
    const refs = all.filter((s) => s.key === "@id" && !/^\$\.@graph\[\d+\]\.@id$/.test(s.path)).map((s) => s.value);
    for (const ref of refs) expect(ids, ref).toContain(ref);
  });

  it("ends its breadcrumb on the page itself", () => {
    const [crumbs] = nodesOfType(path, "BreadcrumbList") as ReturnType<typeof breadcrumbList>[];
    expect(crumbs.itemListElement.at(-1)?.item).toBe(absoluteUrl(r.path));
    expect(crumbs.itemListElement.map((i) => i.position)).toEqual(crumbs.itemListElement.map((_, i) => i + 1));
  });
});

describe("serializeJsonLd", () => {
  it("escapes '<' so copy can never close the script tag", () => {
    const graph = pageGraph("/");
    const hostile = { ...graph, "@graph": [{ ...graph["@graph"][0], name: "</script><script>alert(1)</script>" }] };
    const out = serializeJsonLd(hostile as typeof graph);
    expect(out).not.toContain("<");
    expect(JSON.parse(out)["@graph"][0].name).toBe("</script><script>alert(1)</script>");
  });

  it("refuses a path that isn't an indexable page", () => {
    expect(() => pageGraph("/start")).toThrow(/No indexable route/);
    expect(() => pageGraph("/thank-you/call")).toThrow(/No indexable route/);
  });
});
