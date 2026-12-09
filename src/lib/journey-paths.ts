/**
 * The pages a visitor journey may mention (see lib/journey): every public, indexable page
 * (the /intro booking page among them), the /start landing page and the five thank-you pages. Nothing else:
 * no per-lead report (/s/<slug>), no API route, no unknown path.
 *
 * Server-side only. The route list pulls in the site's copy and every case study, so the
 * browser never imports this file: the root layout hands the list to JourneyRecorder as a
 * prop, and lib/journey-schema checks submitted journeys against it.
 */

import { OFFER_SLUGS } from "@/lib/booking";
import { indexableRoutes } from "@/lib/seo/routes";

export const RECORDABLE_PATHS: readonly string[] = [
  ...indexableRoutes.map((route) => route.path),
  "/start",
  ...OFFER_SLUGS.map((slug) => `/thank-you/${slug}`),
];

const recordable: ReadonlySet<string> = new Set(RECORDABLE_PATHS);

/** True only for an exact pathname on the list: no query string, hash, trailing slash or full URL. */
export const isRecordablePath = (pathname: unknown): pathname is string =>
  typeof pathname === "string" && recordable.has(pathname);
