import { publishedCaseStudies } from "@/content/case-studies";
import { contact, diagnostic, intro, retainers, scorecard, servicesPage, workIndex } from "@/content/site";

/**
 * The one list of public, indexable pages. Everything search engines and AI crawlers read
 * about a page comes from its entry here: the canonical tag and <title>/description
 * (lib/metadata `routeMetadata`), the sitemap (app/sitemap.ts), the JSON-LD (lib/seo/schema)
 * and /llms.txt (lib/seo/llms). Add a page here and all four follow; routes.test.ts fails
 * if a page file exists that is neither listed here nor in its not-indexed list.
 *
 * Not listed on purpose (they stay out of search): /start (ads landing page, noindex),
 * /s/<slug> (per-lead reports, noindex) and /thank-you/<offer> (booking confirmations, noindex).
 */

export const SITE_URL = "https://www.sarisari.design";
export const SITE_NAME = "Sari Sari Design";
// Mirrors the homepage hero (hero.headline / eyebrow / subhead in content/site.ts).
export const SITE_TITLE = "Sari Sari | Design that turns users into regulars";
export const SITE_DESCRIPTION =
  "A senior-led design and development studio helping Seed to Series A founders launch, fix and grow products people trust.";

export type RouteKind = "home" | "services" | "service" | "work" | "case-study" | "tool" | "contact" | "legal";

export type SiteRoute = {
  /** Site-relative path, no trailing slash ("/" for the homepage). */
  path: string;
  kind: RouteKind;
  /** The page's <title> (the layout adds the site suffix) and its schema.org name. */
  title: string;
  /** Meta description, reused in JSON-LD and llms.txt. The legal pages have none. */
  description?: string;
  /** Short name used in breadcrumbs and as the link text in llms.txt. */
  label: string;
};

const staticRoutes: SiteRoute[] = [
  { path: "/", kind: "home", title: SITE_TITLE, description: SITE_DESCRIPTION, label: "Home" },
  { path: "/services", kind: "services", title: "Services", description: servicesPage.intro, label: "Services" },
  { path: "/services/retainers", kind: "service", title: "Retainers", description: retainers.intro, label: "Retainers" },
  {
    path: "/services/activation-diagnostic",
    kind: "service",
    title: "Activation Diagnostic",
    description: diagnostic.intro,
    label: "Activation Diagnostic",
  },
  { path: "/work", kind: "work", title: "Work", description: workIndex.intro, label: "Work" },
  {
    path: "/scorecard-preview",
    kind: "tool",
    title: scorecard.page.meta.title,
    description: scorecard.page.meta.description,
    label: scorecard.page.meta.title,
  },
  { path: "/contact", kind: "contact", title: "Contact", description: contact.intro, label: "Contact" },
  // The booking page. "contact" gives it the ContactPage markup and the llms.txt Contact section.
  { path: "/intro", kind: "contact", title: intro.meta.title, description: intro.meta.description, label: "Book a call" },
  { path: "/privacy", kind: "legal", title: "Privacy Policy", label: "Privacy Policy" },
  { path: "/terms", kind: "legal", title: "Terms & Conditions", label: "Terms & Conditions" },
];

const caseStudyRoutes: SiteRoute[] = publishedCaseStudies.flatMap((c) =>
  c.page
    ? [{ path: `/work/${c.slug}`, kind: "case-study" as const, title: c.page.title, description: c.page.intro, label: c.client }]
    : [],
);

/** Every indexable page, in sitemap order. */
export const indexableRoutes: readonly SiteRoute[] = [...staticRoutes, ...caseStudyRoutes];

export const getRoute = (path: string): SiteRoute | undefined => indexableRoutes.find((r) => r.path === path);

/** Absolute URL on the canonical host. The homepage is the bare origin (no trailing slash), as in the sitemap. */
export const absoluteUrl = (path: string): string => (path === "/" ? SITE_URL : `${SITE_URL}${path}`);

/**
 * The page's ancestors from the homepage down to the page itself, following the URL:
 * /work/disco → [Home, Work, Disco]. A path segment with no page of its own is skipped.
 */
export function breadcrumbTrail(route: SiteRoute): SiteRoute[] {
  const segments = route.path.split("/").filter(Boolean);
  const paths = ["/", ...segments.map((_, i) => `/${segments.slice(0, i + 1).join("/")}`)];
  return paths.flatMap((p) => getRoute(p) ?? []);
}
