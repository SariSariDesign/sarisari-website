import { publishedCaseStudies, type CaseStudy } from "@/content/case-studies";
import {
  about,
  CONTACT_EMAIL,
  diagnostic,
  faq,
  hero,
  LINKEDIN_URL,
  retainers,
  scorecard,
  services,
  servicesPage,
} from "@/content/site";
import {
  absoluteUrl,
  breadcrumbTrail,
  getRoute,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  type SiteRoute,
} from "./routes";

/**
 * Structured data (schema.org JSON-LD) for every indexable page, built from the same
 * content the pages render (content/site.ts, content/case-studies) and the route list in
 * ./routes. `pageGraph(path)` is the only entry point pages need (via <JsonLd path>).
 *
 * Rule: markup must match what a visitor can read on that page. Nothing is written here
 * that isn't already site copy. A value that is missing or still a ⚠️ placeholder is left
 * out, never guessed. Prices are only emitted when the page shows a real figure.
 */

// ── Types ────────────────────────────────────────────────────────────────────────────

type Ref = { "@id": string };

export type PersonNode = { "@type": "Person"; name: string; jobTitle?: string };

export type OrganizationNode = {
  "@type": "Organization";
  "@id": string;
  name: string;
  alternateName?: string;
  legalName?: string;
  url: string;
  description?: string;
  email?: string;
  sameAs?: string[];
  founder?: PersonNode[];
};

export type WebSiteNode = {
  "@type": "WebSite";
  "@id": string;
  url: string;
  name: string;
  description: string;
  inLanguage: string;
  publisher: Ref;
};

export type WebPageNode = {
  "@type": "WebPage" | "CollectionPage" | "ContactPage";
  "@id": string;
  url: string;
  name: string;
  description?: string;
  inLanguage: string;
  isPartOf: Ref;
  breadcrumb: Ref;
  about?: Ref;
  mainEntity?: Ref;
};

export type ListItemNode = { "@type": "ListItem"; position: number; name: string; item: string };

export type BreadcrumbListNode = { "@type": "BreadcrumbList"; "@id": string; itemListElement: ListItemNode[] };

export type OfferNode = {
  "@type": "Offer";
  name: string;
  description?: string;
  url: string;
  /** One-off price in whole dollars. */
  price?: number;
  priceCurrency?: "USD";
  /** Recurring price, e.g. per month. */
  priceSpecification?: {
    "@type": "UnitPriceSpecification";
    price: number;
    priceCurrency: "USD";
    unitCode: "MON";
    unitText: "month";
  };
};

/** A "From $X" price: only the lower bound is known. A "/mo" suffix adds the monthly unit. */
export type AggregateOfferNode = {
  "@type": "AggregateOffer";
  lowPrice: number;
  priceCurrency: "USD";
  url: string;
  priceSpecification?: OfferNode["priceSpecification"];
};

export type ServiceNode = {
  "@type": "Service";
  "@id"?: string;
  name: string;
  description?: string;
  url?: string;
  provider: Ref;
  offers?: OfferNode[] | AggregateOfferNode;
};

export type ItemListNode = {
  "@type": "ItemList";
  "@id": string;
  itemListElement: (
    | { "@type": "ListItem"; position: number; item: ServiceNode }
    | { "@type": "ListItem"; position: number; name: string; url: string }
  )[];
};

export type ArticleNode = {
  "@type": "Article";
  "@id": string;
  headline: string;
  description: string;
  url: string;
  image?: string[];
  keywords?: string;
  inLanguage: string;
  mainEntityOfPage: Ref;
  author: Ref;
  publisher: Ref;
  about?: { "@type": "Organization"; name: string };
};

export type QuestionNode = {
  "@type": "Question";
  name: string;
  acceptedAnswer: { "@type": "Answer"; text: string };
};

export type FaqPageNode = { "@type": "FAQPage"; "@id": string; url: string; isPartOf: Ref; mainEntity: QuestionNode[] };

export type GraphNode =
  | OrganizationNode
  | WebSiteNode
  | WebPageNode
  | BreadcrumbListNode
  | ServiceNode
  | ItemListNode
  | ArticleNode
  | FaqPageNode;

export type JsonLdGraph = { "@context": "https://schema.org"; "@graph": GraphNode[] };

// ── Guards ───────────────────────────────────────────────────────────────────────────

/** True for copy that isn't final: the ⚠️ draft marker, a "$X" stand-in price, or nothing at all. */
export const isPlaceholder = (s: string): boolean => s.trim() === "" || /\u26A0|\$X\b|\bTBD\b|\bTODO\b|lorem ipsum/i.test(s);

/** The text if it is real copy, otherwise undefined (so the field is left out). */
const text = (s: string | null | undefined): string | undefined => (s && !isPlaceholder(s) ? s : undefined);

/** Drops keys whose value is undefined, so a missing fact never renders as an empty field. */
function compact<T extends object>(node: T): T {
  return Object.fromEntries(Object.entries(node).filter(([, v]) => v !== undefined)) as T;
}

export type ParsedPrice = { amount: number; from: boolean; monthly: boolean };

/**
 * Reads a displayed price: "$1,500" → 1500, "From $1,500" or "$8,000+" → 1500/8000 as a
 * lower bound. A "/mo" or "/ month" suffix ("From $8,000/mo", "$8,000 / month") marks the
 * figure as monthly. Anything else ("Let's talk", "⚠️ $X,000") is not a price → null.
 */
export function parsePrice(display: string): ParsedPrice | null {
  const m = /^(From )?\$(\d{1,3}(?:,\d{3})*)(\+)?(\s*\/\s*(?:mo|month))?$/i.exec(display.trim());
  if (!m) return null;
  return { amount: Number(m[2].replaceAll(",", "")), from: Boolean(m[1] || m[3]), monthly: Boolean(m[4]) };
}

/** The monthly price specification shared by exact and "From" offers. */
const monthlySpec = (amount: number): NonNullable<OfferNode["priceSpecification"]> => ({
  "@type": "UnitPriceSpecification",
  price: amount,
  priceCurrency: "USD",
  unitCode: "MON",
  unitText: "month",
});

// ── Site-wide nodes ──────────────────────────────────────────────────────────────────

const ORG_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;
const LANG = "en"; // <html lang="en"> in app/layout.tsx
const orgRef: Ref = { "@id": ORG_ID };

/** The studio. Every value is on the site: hero, footer, About section, legal line. */
export function organization(): OrganizationNode {
  const founders = about.members
    .filter((m) => /founder/i.test(m.role))
    .map((m): PersonNode => ({ "@type": "Person", name: m.name, jobTitle: m.role }));
  return compact<OrganizationNode>({
    "@type": "Organization",
    "@id": ORG_ID,
    name: SITE_NAME,
    alternateName: "Sari Sari",
    legalName: text(scorecard.legal.entity),
    url: SITE_URL,
    description: text(hero.subhead),
    email: text(CONTACT_EMAIL),
    sameAs: [LINKEDIN_URL],
    founder: founders.length > 0 ? founders : undefined,
  });
}

export function website(): WebSiteNode {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: SITE_URL,
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    inLanguage: LANG,
    publisher: orgRef,
  };
}

// ── Per-page nodes ───────────────────────────────────────────────────────────────────

/** A node's @id: the page URL plus a fragment. The homepage's ids hang off "/#…", like the site-wide ones. */
const pageId = (route: SiteRoute, fragment: string) =>
  `${absoluteUrl(route.path)}${route.path === "/" ? "/" : ""}#${fragment}`;

const WEB_PAGE_TYPE: Partial<Record<SiteRoute["kind"], WebPageNode["@type"]>> = {
  work: "CollectionPage",
  contact: "ContactPage",
};

export function webPage(route: SiteRoute, mainEntity?: Ref): WebPageNode {
  return compact<WebPageNode>({
    "@type": WEB_PAGE_TYPE[route.kind] ?? "WebPage",
    "@id": pageId(route, "webpage"),
    url: absoluteUrl(route.path),
    name: route.title,
    description: text(route.description),
    inLanguage: LANG,
    isPartOf: { "@id": WEBSITE_ID },
    breadcrumb: { "@id": pageId(route, "breadcrumb") },
    about: route.kind === "home" ? orgRef : undefined,
    mainEntity,
  });
}

/** Home → … → this page, following the URL. */
export function breadcrumbList(route: SiteRoute): BreadcrumbListNode {
  return {
    "@type": "BreadcrumbList",
    "@id": pageId(route, "breadcrumb"),
    itemListElement: breadcrumbTrail(route).map((r, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: r.label,
      item: absoluteUrl(r.path),
    })),
  };
}

/** Questions and answers exactly as the page's accordion shows them. */
export function faqPage(route: SiteRoute, items: { q: string; a: string }[]): FaqPageNode {
  return {
    "@type": "FAQPage",
    "@id": pageId(route, "faq"),
    url: absoluteUrl(route.path),
    isPartOf: { "@id": pageId(route, "webpage") },
    mainEntity: items.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };
}

type PricedItem = { name: string; description?: string; price: string; period?: string; url: string };

/** An Offer for a card that shows a real, exact price; null when the price is a range, a placeholder or "Let's talk". */
function exactOffer(item: PricedItem): OfferNode | null {
  const price = parsePrice(item.price);
  if (!price || price.from || isPlaceholder(item.name)) return null;
  const base: OfferNode = { "@type": "Offer", name: item.name, description: text(item.description), url: item.url };
  if (!item.period) {
    // The price itself may carry the unit ("$8,000/mo"); otherwise it is a one-off price.
    if (price.monthly) return compact<OfferNode>({ ...base, priceSpecification: monthlySpec(price.amount) });
    return compact<OfferNode>({ ...base, price: price.amount, priceCurrency: "USD" });
  }
  // Only "/ month" is in use; any other period is left out rather than misread as a one-off price.
  if (!/^\/\s*month$/i.test(item.period.trim())) return null;
  return compact<OfferNode>({ ...base, priceSpecification: monthlySpec(price.amount) });
}

/** A service page (/services/<x>): the service, plus an Offer per tier whose price is on the page. */
export function serviceWithOffers(route: SiteRoute, tiers: PricedItem[]): ServiceNode {
  const offers = tiers.flatMap((t) => exactOffer(t) ?? []);
  return compact<ServiceNode>({
    "@type": "Service",
    "@id": pageId(route, "service"),
    name: route.label,
    description: text(route.description),
    url: absoluteUrl(route.path),
    provider: orgRef,
    offers: offers.length > 0 ? offers : undefined,
  });
}

/** /services: the six services in the list, in order. */
export function servicesList(route: SiteRoute): ItemListNode {
  return {
    "@type": "ItemList",
    "@id": pageId(route, "services"),
    itemListElement: services.cards.map((card, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: compact<ServiceNode>({ "@type": "Service", name: card.title, description: text(card.body), provider: orgRef }),
    })),
  };
}

/**
 * /services: the "ways to work with us" cards. Each links to its own service page and
 * shares that page's @id, so crawlers read them as the same service. A "From $X" price
 * becomes a lower bound; a placeholder price is left out.
 */
export function serviceCards(): ServiceNode[] {
  return servicesPage.offers.flatMap((card) => {
    const target = getRoute(card.cta.href);
    if (!target || isPlaceholder(card.name)) return [];
    const price = parsePrice(card.price);
    const url = absoluteUrl(target.path);
    return [
      compact<ServiceNode>({
        "@type": "Service",
        "@id": pageId(target, "service"),
        name: card.name,
        description: text(card.body),
        url,
        provider: orgRef,
        offers: price
          ? price.from
            ? compact<AggregateOfferNode>({
                "@type": "AggregateOffer",
                lowPrice: price.amount,
                priceCurrency: "USD",
                url,
                priceSpecification: price.monthly ? monthlySpec(price.amount) : undefined,
              })
            : [exactOffer({ name: card.name, price: card.price, url }) as OfferNode]
          : undefined,
      }),
    ];
  });
}

/** /work: the published case studies, named as the cards name them (by client). */
export function workList(route: SiteRoute): ItemListNode {
  return {
    "@type": "ItemList",
    "@id": pageId(route, "case-studies"),
    itemListElement: publishedCaseStudies.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.client,
      url: absoluteUrl(`/work/${c.slug}`),
    })),
  };
}

/**
 * A case study as an Article. Headline, description, image and tags are the page's own;
 * the studio is author and publisher. No dates: the content has none.
 */
export function caseStudyArticle(route: SiteRoute, study: CaseStudy): ArticleNode | null {
  const page = study.page;
  if (!page) return null;
  const tags = page.tags.filter((t) => !isPlaceholder(t));
  return compact<ArticleNode>({
    "@type": "Article",
    "@id": pageId(route, "article"),
    headline: page.title,
    description: page.intro,
    url: absoluteUrl(route.path),
    image: page.heroImage ? [absoluteUrl(page.heroImage)] : undefined,
    keywords: tags.length > 0 ? tags.join(", ") : undefined,
    inLanguage: LANG,
    mainEntityOfPage: { "@id": pageId(route, "webpage") },
    author: orgRef,
    publisher: orgRef,
    about: text(study.client) ? { "@type": "Organization", name: study.client } : undefined,
  });
}

// ── Assembly ─────────────────────────────────────────────────────────────────────────

/** The page-specific nodes, and which of them the WebPage points at as its main entity. */
function pageNodes(route: SiteRoute): { nodes: GraphNode[]; main?: Ref } {
  const url = absoluteUrl(route.path);
  switch (route.path) {
    case "/":
      return { nodes: [faqPage(route, faq.items)] };
    case "/services": {
      const list = servicesList(route);
      const faqItems = servicesPage.faqItems().map((f) => ({ q: f.label, a: f.body }));
      return { nodes: [list, ...serviceCards(), faqPage(route, faqItems)], main: { "@id": list["@id"] } };
    }
    case "/services/retainers": {
      const service = serviceWithOffers(
        route,
        retainers.tiers.map((t) => ({
          name: t.name,
          description: t.description,
          price: t.price,
          period: t.period,
          url: "id" in t && t.id ? `${url}#${t.id}` : url,
        })),
      );
      return { nodes: [service], main: { "@id": pageId(route, "service") } };
    }
    case "/services/activation-diagnostic": {
      const service = serviceWithOffers(
        route,
        diagnostic.tiers.map((t) => ({ name: t.name, description: t.body, price: t.price, url: `${url}#${t.id}` })),
      );
      return { nodes: [service], main: { "@id": pageId(route, "service") } };
    }
    case "/work": {
      const list = workList(route);
      return { nodes: [list], main: { "@id": list["@id"] } };
    }
  }
  if (route.kind === "case-study") {
    const study = publishedCaseStudies.find((c) => `/work/${c.slug}` === route.path);
    const article = study ? caseStudyArticle(route, study) : null;
    return article ? { nodes: [article], main: { "@id": article["@id"] } } : { nodes: [] };
  }
  return { nodes: [] };
}

/** All structured data for one indexable page, as a single schema.org graph. */
export function pageGraph(path: string): JsonLdGraph {
  const route = getRoute(path);
  if (!route) throw new Error(`No indexable route registered for "${path}" (see lib/seo/routes.ts)`);
  const { nodes, main } = pageNodes(route);
  return {
    "@context": "https://schema.org",
    "@graph": [organization(), website(), webPage(route, main), breadcrumbList(route), ...nodes],
  };
}

/** JSON for a <script type="application/ld+json">; "<" is escaped so copy can never close the tag. */
export const serializeJsonLd = (graph: JsonLdGraph): string => JSON.stringify(graph).replace(/</g, "\\u003c");
