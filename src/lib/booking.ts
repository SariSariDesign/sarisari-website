/**
 * The five things a visitor can book, in one place: each offer's Calendly link, the
 * thank-you page Calendly sends them back to, and the analytics label for its buttons.
 *
 * The Calendly links themselves stay in content/site.ts (pages still import them from there);
 * this map only groups them by offer. Must not import lib/tracking (tracking imports this).
 */

import {
  AUDIT_BOOKING_URL,
  BOOKING_URL,
  DESIGN_PARTNER_BOOKING_URL,
  DESIGN_PLUS_BOOKING_URL,
  DIAGNOSTIC_BOOKING_URL,
} from "@/content/site";

export const OFFER_SLUGS = ["call", "the-audit", "the-diagnostic", "design-plus", "the-design-partner"] as const;
export type OfferSlug = (typeof OFFER_SLUGS)[number];

export type BookingOffer = {
  calendlyUrl: string;
  thankYouPath: `/thank-you/${OfferSlug}`;
  /** The `<target>` half of a `data-track` label (see ctaTrack in lib/tracking). */
  trackTarget: string;
};

export const BOOKING_OFFERS: Record<OfferSlug, BookingOffer> = {
  // The 30-min call: every general "Book a call".
  call: { calendlyUrl: BOOKING_URL, thankYouPath: "/thank-you/call", trackTarget: "book_call" },
  "the-audit": { calendlyUrl: AUDIT_BOOKING_URL, thankYouPath: "/thank-you/the-audit", trackTarget: "book_audit" },
  "the-diagnostic": {
    calendlyUrl: DIAGNOSTIC_BOOKING_URL,
    thankYouPath: "/thank-you/the-diagnostic",
    trackTarget: "book_diagnostic",
  },
  "design-plus": {
    calendlyUrl: DESIGN_PLUS_BOOKING_URL,
    thankYouPath: "/thank-you/design-plus",
    trackTarget: "book_design_plus",
  },
  "the-design-partner": {
    calendlyUrl: DESIGN_PARTNER_BOOKING_URL,
    thankYouPath: "/thank-you/the-design-partner",
    trackTarget: "book_design_partner",
  },
};

export const isOfferSlug = (v: unknown): v is OfferSlug =>
  typeof v === "string" && (OFFER_SLUGS as readonly string[]).includes(v);

/** The offer to book. Anything that isn't one of the five slugs means the intro call. */
export const resolveOffer = (v: unknown): OfferSlug => (isOfferSlug(v) ? v : "call");

/** Origin + path of an absolute URL, without query, hash or trailing slash. */
function linkKey(href: string): string | undefined {
  try {
    const url = new URL(href);
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return undefined; // Relative or malformed: not a Calendly link.
  }
}

/** The offer a Calendly link books, whatever query string it carries. */
export function offerForCalendlyUrl(href: string): OfferSlug | undefined {
  const key = linkKey(href);
  if (!key) return undefined;
  return OFFER_SLUGS.find((slug) => linkKey(BOOKING_OFFERS[slug].calendlyUrl) === key);
}
