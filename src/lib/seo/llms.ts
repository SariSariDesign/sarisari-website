import { BOOKING_URL, CONTACT_EMAIL } from "@/content/site";
import { absoluteUrl, indexableRoutes, SITE_DESCRIPTION, SITE_NAME, type RouteKind, type SiteRoute } from "./routes";
import { isPlaceholder } from "./schema";

/**
 * /llms.txt: a short markdown map of the site for AI assistants (https://llmstxt.org).
 * H1 site name, a blockquote summary, then sections of links with one-line descriptions.
 *
 * Built from the same route list as the sitemap, canonical tags and JSON-LD, so it lists
 * exactly the public, indexable pages and uses each page's existing description. Nothing
 * here is new copy. "Optional" is the convention's name for links an assistant can skip.
 */

const SECTIONS: { heading: string; kinds: RouteKind[] }[] = [
  { heading: "Overview", kinds: ["home"] },
  { heading: "Services", kinds: ["services", "service", "tool"] },
  { heading: "Work", kinds: ["work", "case-study"] },
  { heading: "Contact", kinds: ["contact"] },
  { heading: "Optional", kinds: ["legal"] },
];

/** Case studies read "Client: headline"; every other page uses its short name. */
const linkText = (r: SiteRoute) => (r.kind === "case-study" ? `${r.label}: ${r.title}` : r.label);

function line(r: SiteRoute): string {
  const link = `- [${linkText(r)}](${absoluteUrl(r.path)})`;
  return r.description && !isPlaceholder(r.description) ? `${link}: ${r.description}` : link;
}

export function buildLlmsTxt(routes: readonly SiteRoute[] = indexableRoutes): string {
  const sections = SECTIONS.flatMap(({ heading, kinds }) => {
    const pages = routes.filter((r) => kinds.includes(r.kind));
    return pages.length > 0 ? [`## ${heading}\n\n${pages.map(line).join("\n")}`] : [];
  });
  return [
    `# ${SITE_NAME}`,
    `> ${SITE_DESCRIPTION}`,
    `Email: ${CONTACT_EMAIL}. Book a call: ${BOOKING_URL}`,
    ...sections,
  ].join("\n\n") + "\n";
}
