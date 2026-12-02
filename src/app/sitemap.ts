import type { MetadataRoute } from "next";
import { absoluteUrl, indexableRoutes } from "@/lib/seo/routes";

/**
 * Generated at /sitemap.xml from the list of indexable pages (lib/seo/routes.ts), the same
 * list that drives canonical tags, JSON-LD and /llms.txt. Thank-you pages, scorecard share
 * links (/s/*) and the ads squeeze page aren't in that list, so they stay out.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return indexableRoutes.map((route) => ({
    url: absoluteUrl(route.path),
    lastModified: new Date(),
    priority: route.kind === "home" ? 1 : 0.7,
  }));
}
