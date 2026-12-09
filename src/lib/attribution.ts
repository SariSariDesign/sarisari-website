/**
 * Booking attribution: carry the campaign tags a visitor arrived with into Calendly, so each
 * booking records where it came from.
 *
 * Calendly keeps five tracking fields on a booking (utm_source, utm_medium, utm_campaign,
 * utm_content, utm_term) and reads them from the scheduling URL's query string. Only those
 * five are ever read or sent. It has no field for an ad click ID, so gclid, gbraid and wbraid
 * (and every other query key) never reach Calendly.
 *
 * Alongside the tags it keeps a small first-touch context for the site's own forms: the
 * landing page's pathname (allowlisted pages only) and the referring site's origin and
 * category. Never the referring page, its query string or credentials.
 *
 * Nothing is written to the visitor's device: no cookie, no localStorage, no sessionStorage.
 * The tags and the context are held in memory for the life of the page. They survive in-site
 * navigation (which is client-side) but not a reload or a later visit, by design.
 *
 * A visitor who used "Your privacy choices" gets the plain link, no tags and no context, and
 * what was remembered is deleted the moment they choose.
 */

import { hasRecordablePaths, isRecordablePath } from "@/lib/recordable-paths";
import { hasOptedOut, onOptOut } from "@/lib/tracking";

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

// ---- First-touch context: where the visit started ----

/** What kind of site sent the visitor. Worked out from the referrer's host, never taken on trust. */
export const REFERRER_CATEGORIES = ["search", "social", "ai", "other"] as const;
export type ReferrerCategory = (typeof REFERRER_CATEGORIES)[number];
export type Referrer = { origin: string; category: ReferrerCategory };

/**
 * Where this visit started, reduced to what is safe to keep:
 * - `landing`: the first page's pathname, and only if it is on the page allowlist
 *   (lib/recordable-paths). Never a query string or hash; never a report page (/s/<slug>).
 * - `referrer`: the referring site's scheme and host, plus its category. Never the page the
 *   visitor came from, its query string (a search query, a token) or credentials.
 */
export type FirstTouchContext = { landing?: string; referrer?: Referrer };

/** Longest origin kept. A longer one (a hostname near the 253-character DNS limit) is dropped, not cut. */
export const REFERRER_ORIGIN_MAX_LENGTH = 255;

/** A public DNS name: dot-separated labels ending in a top-level domain that starts with a letter (so not an IP address). */
const PUBLIC_HOSTNAME = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
/** Top-level names that never resolve on the public internet: a host under one is someone's private network. */
const PRIVATE_TLDS = new Set([
  "local",
  "localhost",
  "localdomain",
  "internal",
  "intranet",
  "intra",
  "private",
  "lan",
  "home",
  "arpa",
  "corp",
  "mail",
  "test",
  "invalid",
  "example",
  "onion",
]);

const isPublicHostname = (host: string) =>
  host.length <= 253 && PUBLIC_HOSTNAME.test(host) && !PRIVATE_TLDS.has(host.slice(host.lastIndexOf(".") + 1));

/** True when `host` is `domain` itself or a subdomain of it (so "notlinkedin.com" is not "linkedin.com"). */
const under = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

const AI_HOSTS = ["chatgpt.com", "openai.com", "perplexity.ai", "claude.ai", "gemini.google.com", "copilot.microsoft.com"];
const SEARCH_HOSTS = [
  "bing.com",
  "duckduckgo.com",
  "yahoo.com",
  "ecosia.org",
  "search.brave.com",
  "baidu.com",
  "yandex.com",
  "yandex.ru",
  "startpage.com",
  "kagi.com",
];
/** Google Search itself, on any country domain. Other Google products (Mail, Docs) are not search. */
const GOOGLE_SEARCH = /^(?:www\.)?google\.(?:com|[a-z]{2}|com?\.[a-z]{2})$/;
const SOCIAL_HOSTS = [
  "linkedin.com",
  "lnkd.in",
  "facebook.com",
  "instagram.com",
  "threads.net",
  "threads.com",
  "twitter.com",
  "x.com",
  "t.co",
  "reddit.com",
  "youtube.com",
  "tiktok.com",
  "bsky.app",
  "news.ycombinator.com",
];

function referrerCategory(host: string): ReferrerCategory {
  if (AI_HOSTS.some((domain) => under(host, domain))) return "ai";
  if (GOOGLE_SEARCH.test(host) || SEARCH_HOSTS.some((domain) => under(host, domain))) return "search";
  if (SOCIAL_HOSTS.some((domain) => under(host, domain))) return "social";
  return "other";
}

/**
 * Reduce a referrer URL to its origin (`https://www.example.com`) and category. Returns
 * nothing for anything that isn't a plain http(s) address of a public site: other schemes,
 * credentials in the URL, IP addresses, localhost and private-network hosts, unusual ports,
 * and the site's own origin when `selfOrigin` is given. Pure and safe on the server; never throws.
 */
export function sanitizeReferrer(raw: unknown, selfOrigin?: string): Referrer | undefined {
  if (typeof raw !== "string") return undefined;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return undefined;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  if (url.username || url.password || url.port) return undefined;
  if (!isPublicHostname(url.hostname)) return undefined;
  const origin = `${url.protocol}//${url.hostname}`; // Rebuilt from parts: path, query and hash can't come along.
  if (origin.length > REFERRER_ORIGIN_MAX_LENGTH || origin === selfOrigin) return undefined;
  return { origin, category: referrerCategory(url.hostname) };
}

// ---- Browser state (client components only) ----

/** The first non-empty set of tags seen in this page's lifetime. In memory only. */
let firstTouch: Utm = {};
/** Where the visit started. In memory only. Read once per page lifetime, then never again. */
let context: FirstTouchContext = {};
let contextCaptured = false;
let unsubscribe: (() => void) | null = null;

/** What to read instead of the page's own URL and referrer (tests). */
type FirstTouchInput = { search?: string; pathname?: string; referrer?: string; navigationType?: string };

/** How this page was reached: "navigate", "reload", "back_forward" or "prerender". */
function navigationType(): string | undefined {
  try {
    return (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type;
  } catch {
    return undefined;
  }
}

function isOwnOrigin(referrer: string): boolean {
  try {
    return new URL(referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

function readContext(input: FirstTouchInput): FirstTouchContext {
  const referrer = input.referrer ?? document.referrer;
  const type = input.navigationType ?? navigationType();
  // A reload, a Back/Forward load, or a full page load from another page of this site is not
  // where the visit started. The first touch was lost with the earlier page; don't invent one.
  if (type === "reload" || type === "back_forward" || isOwnOrigin(referrer)) return {};
  const found: FirstTouchContext = {};
  const pathname = input.pathname ?? window.location.pathname;
  if (isRecordablePath(pathname)) found.landing = pathname;
  const from = sanitizeReferrer(referrer);
  if (from) found.referrer = from;
  return found;
}

/**
 * Remember where this visit started: the tags on the current URL (unless an earlier URL
 * already had some), the landing page and the referring site. Call on first load, before
 * in-site navigation drops the query string. Does nothing for a visitor who opted out.
 */
export function captureFirstTouch(input: FirstTouchInput = {}): void {
  if (typeof window === "undefined") return;
  // Deleting on opt-out doesn't depend on any component being mounted.
  unsubscribe ??= onOptOut(clearFirstTouch);
  if (forgetIfOptedOut()) return;
  if (Object.keys(firstTouch).length === 0) firstTouch = readUtm(input.search ?? window.location.search);
  // The landing page needs the allowlist; wait for it rather than guess.
  if (!contextCaptured && hasRecordablePaths()) {
    contextCaptured = true;
    context = readContext(input);
  }
}

/**
 * Forget everything remembered about how the visit started. Called when the visitor uses
 * "Your privacy choices". The context is not read again afterwards: a later page is not
 * the landing page.
 */
export function clearFirstTouch(): void {
  firstTouch = {};
  context = {};
  contextCaptured = true;
}

/**
 * Whether the visitor opted out; if so, what was remembered is deleted, not just hidden.
 * The subscription in `captureFirstTouch` covers an opt-out on this page; this covers one
 * made in another tab, which only shows up in storage.
 */
function forgetIfOptedOut(): boolean {
  if (!hasOptedOut()) return false;
  clearFirstTouch();
  return true;
}

/**
 * The tags this visitor first arrived with (a copy). Empty on the server, for an untagged
 * visitor, and for a visitor who used "Your privacy choices".
 */
export function firstTouchUtm(): Utm {
  if (typeof window === "undefined" || forgetIfOptedOut()) return {};
  captureFirstTouch();
  return { ...firstTouch };
}

/**
 * Where this visit started (a copy): landing pathname and referring site. Empty on the
 * server, before `captureFirstTouch` has run, and for a visitor who used "Your privacy choices".
 */
export function firstTouchContext(): FirstTouchContext {
  if (typeof window === "undefined" || forgetIfOptedOut()) return {};
  return { ...context, ...(context.referrer ? { referrer: { ...context.referrer } } : {}) };
}

/** Test hook: a reload starts with nothing remembered. */
export function resetAttributionForTests() {
  unsubscribe?.();
  unsubscribe = null;
  firstTouch = {};
  context = {};
  contextCaptured = false;
}

/**
 * A Calendly URL with the visitor's campaign tags added. Returns the URL unchanged on the
 * server, for non-Calendly links, and for a visitor who used "Your privacy choices".
 */
export function attributedBookingUrl(href: string): string {
  if (typeof window === "undefined" || !isBookingUrl(href) || hasOptedOut()) return href;
  return withUtm(href, firstTouchUtm());
}
