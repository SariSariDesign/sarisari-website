/**
 * Booking attribution: carry the campaign tags a visitor arrived with into Calendly, so each
 * booking records where it came from.
 *
 * Calendly keeps five tracking fields on a booking (utm_source, utm_medium, utm_campaign,
 * utm_content, utm_term) and reads them from the scheduling URL's query string. Only those
 * five are ever read or sent. It has no field for an ad click ID, so gclid, gbraid and wbraid
 * (and every other query key) never reach Calendly.
 *
 * Nothing is written to the visitor's device: no cookie, no localStorage, no sessionStorage.
 * The tags are held in memory for the life of the page. They survive in-site navigation
 * (which is client-side) but not a reload or a later visit, by design.
 *
 * A visitor who used "Your privacy choices" gets the plain link and no tags.
 */

import { hasOptedOut } from "@/lib/tracking";

/** The only campaign fields Calendly stores on a booking. Nothing else is forwarded. */
export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
export type UtmKey = (typeof UTM_KEYS)[number];
export type Utm = Partial<Record<UtmKey, string>>;

/** Google Ads click IDs. One of these on the landing URL means a paid Google click. */
const GOOGLE_CLICK_ID_KEYS = ["gclid", "gbraid", "wbraid"] as const;

/** Calendly doesn't track a UTM value longer than this. */
export const UTM_MAX_LENGTH = 255;

const BOOKING_HOST = "calendly.com";

/** The campaign tags in a query string: the five allowed keys, trimmed, empty ones dropped. */
export function readUtm(search: string): Utm {
  const params = new URLSearchParams(search);
  const utm: Utm = {};
  for (const key of UTM_KEYS) {
    const value = params.get(key)?.trim().slice(0, UTM_MAX_LENGTH);
    if (value) utm[key] = value;
  }
  // An auto-tagged Google ad can arrive with a click ID and no source. Label it the way GA4
  // labels the same visit (google / cpc). The click ID itself stays out.
  if (!utm.utm_source && GOOGLE_CLICK_ID_KEYS.some((key) => params.get(key))) {
    utm.utm_source = "google";
    utm.utm_medium ??= "cpc";
  }
  return utm;
}

/** True for an https link to Calendly itself (not a look-alike host, not a relative link). */
export function isBookingUrl(href: string): boolean {
  try {
    const url = new URL(href);
    return url.protocol === "https:" && url.hostname === BOOKING_HOST;
  } catch {
    return false;
  }
}

/** Add the tags to a Calendly URL. A tag already on the link is kept; other links are returned as they are. */
export function withUtm(href: string, utm: Utm): string {
  if (!isBookingUrl(href)) return href;
  const url = new URL(href);
  let changed = false;
  for (const key of UTM_KEYS) {
    const value = utm[key];
    if (value && !url.searchParams.has(key)) {
      url.searchParams.set(key, value);
      changed = true;
    }
  }
  return changed ? url.toString() : href;
}

// ---- Browser state (client components only) ----

/** The first non-empty set of tags seen in this page's lifetime. In memory only. */
let firstTouch: Utm = {};

/**
 * Remember the tags on the current URL, unless an earlier URL already had some.
 * Call on first load, before in-site navigation drops the query string.
 */
export function captureFirstTouch(search?: string): void {
  if (typeof window === "undefined" || Object.keys(firstTouch).length > 0 || hasOptedOut()) return;
  firstTouch = readUtm(search ?? window.location.search);
}

/** Forget the tags. Called when the visitor uses "Your privacy choices". */
export function clearFirstTouch(): void {
  firstTouch = {};
}

/**
 * The tags this visitor first arrived with (a copy). Empty on the server, for an untagged
 * visitor, and for a visitor who used "Your privacy choices".
 */
export function firstTouchUtm(): Utm {
  if (typeof window === "undefined" || hasOptedOut()) return {};
  captureFirstTouch();
  return { ...firstTouch };
}

/** Test hook: a reload starts with nothing remembered. */
export function resetAttributionForTests() {
  clearFirstTouch();
}

/**
 * A Calendly URL with the visitor's campaign tags added. Returns the URL unchanged on the
 * server, for non-Calendly links, and for a visitor who used "Your privacy choices".
 */
export function attributedBookingUrl(href: string): string {
  if (typeof window === "undefined" || !isBookingUrl(href) || hasOptedOut()) return href;
  return withUtm(href, firstTouchUtm());
}
