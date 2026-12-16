/**
 * Site tracking, decided in one place.
 *
 * 1. Consent Mode v2 defaults: denied in the EEA, UK and Switzerland, granted elsewhere.
 * 2. A visitor's "Your privacy choices" opt-out, remembered in localStorage and re-applied
 *    on every page load before GTM loads.
 * 3. Google Tag Manager loads only on the production hostnames.
 * 4. dataLayer events the site pushes itself: `generate_lead`, `booking_success` and
 *    `cta_clicked` (a click on a `data-track` element; the label only).
 *
 * Items 1–3 run as one inline <script> at the top of <head> (see `trackingBootScript`).
 * It decides at runtime in the browser from `location.hostname`, not at build time or during
 * server rendering, so the prerendered HTML is identical on every host (no hydration mismatch,
 * no reliance on env vars that differ between build and runtime) and nothing reaches Google
 * from Vercel previews or localhost.
 */

import { DIAGNOSTIC_URL, SCORECARD_URL } from "@/content/site";
import { BOOKING_OFFERS, offerForCalendlyUrl, resolveOffer } from "@/lib/booking";

/** Public container ID (it ships in page HTML). */
export const GTM_ID = "GTM-WGXK2MTZ";

/** GTM loads only when `location.hostname` is exactly one of these. */
export const PRODUCTION_HOSTS = ["www.sarisari.design", "sarisari.design"] as const;

/** ISO 3166-1 alpha-2 codes where all four signals default to denied: EU 27 + EEA (IS, LI, NO) + UK + CH. */
export const CONSENT_DENIED_REGIONS = [
  // EU 27
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE",
  "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  // Rest of the EEA
  "IS", "LI", "NO",
  // United Kingdom (Google uses GB) and Switzerland
  "GB", "CH",
] as const;

export const CONSENT_SIGNALS = ["ad_storage", "ad_user_data", "ad_personalization", "analytics_storage"] as const;

/** localStorage key for the footer opt-out. Value is exactly "denied". */
export const PRIVACY_CHOICE_KEY = "ss_privacy_choice";

/** Calendly "pass event details" query params that carry personal data. Removed from the
 *  URL before GTM loads, so a page_view never records a name, email or answer. */
export const CALENDLY_PII_PARAMS = [
  "invitee_full_name",
  "invitee_first_name",
  "invitee_last_name",
  "invitee_email",
  "text_reminder_number",
  "guests",
];

export const isProductionHost = (hostname: string) =>
  (PRODUCTION_HOSTS as readonly string[]).includes(hostname.toLowerCase());

type Signals = Record<(typeof CONSENT_SIGNALS)[number], "denied" | "granted">;
const allSignals = (v: "denied" | "granted") =>
  Object.fromEntries(CONSENT_SIGNALS.map((s) => [s, v])) as Signals;

/**
 * Body of the boot script, written as ES5 for the browser. Runs with `w` = window and
 * `d` = document. Order matters: consent defaults → stored opt-out → strip PII params → GTM.
 * No `wait_for_update`: there is no consent banner that answers asynchronously, and the stored
 * opt-out is applied synchronously before GTM loads, so tags never need to wait.
 */
const BOOT_BODY = `
var c = ${JSON.stringify({
  gtm: GTM_ID,
  hosts: PRODUCTION_HOSTS,
  regions: CONSENT_DENIED_REGIONS,
  signals: CONSENT_SIGNALS,
  key: PRIVACY_CHOICE_KEY,
  pii: CALENDLY_PII_PARAMS,
})};
w.dataLayer = w.dataLayer || [];
w.gtag = w.gtag || function () { w.dataLayer.push(arguments); };
function all(v) { var o = {}; for (var i = 0; i < c.signals.length; i++) o[c.signals[i]] = v; return o; }
var regional = all('denied'); regional.region = c.regions;
w.gtag('consent', 'default', regional);
w.gtag('consent', 'default', all('granted'));
try { if (w.localStorage.getItem(c.key) === 'denied') w.gtag('consent', 'update', all('denied')); } catch (e) {}
try {
  var p = new URLSearchParams(w.location.search), hit = false;
  p.forEach(function (_v, k) { if (c.pii.indexOf(k) !== -1 || /^answer_\\d+$/.test(k)) hit = true; });
  if (hit) {
    var keys = []; p.forEach(function (_v, k) { keys.push(k); });
    for (var i = 0; i < keys.length; i++) if (c.pii.indexOf(keys[i]) !== -1 || /^answer_\\d+$/.test(keys[i])) p['delete'](keys[i]);
    var q = p.toString();
    w.history.replaceState(w.history.state, '', w.location.pathname + (q ? '?' + q : '') + w.location.hash);
  }
} catch (e) {}
if (c.hosts.indexOf(String(w.location.hostname).toLowerCase()) !== -1) {
  w.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
  var j = d.createElement('script'); j.async = true;
  j.src = 'https://www.googletagmanager.com/gtm.js?id=' + c.gtm;
  var f = d.getElementsByTagName('script')[0];
  if (f && f.parentNode) f.parentNode.insertBefore(j, f); else d.head.appendChild(j);
}
`;

/** The inline script for the top of <head>. */
export const trackingBootScript = () => `(function(w,d){${BOOT_BODY}})(window,document);`;

/** Test hook: run the exact same boot code against a stand-in window. */
export function runTrackingBoot(w: unknown, d: Document) {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  new Function("w", "d", BOOT_BODY)(w, d);
}

// ---- Browser helpers (client components only) ----

type DataLayer = Record<string, unknown>[];

function dataLayer(): DataLayer {
  const w = window as unknown as { dataLayer?: DataLayer };
  w.dataLayer = w.dataLayer || [];
  return w.dataLayer;
}

/** gtag() as Google defines it: pushes the `arguments` object, which GTM requires for consent commands. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function gtag(..._args: unknown[]) {
  // eslint-disable-next-line prefer-rest-params
  dataLayer().push(arguments as unknown as Record<string, unknown>);
}

export function pushEvent(event: string, params: Record<string, unknown> = {}) {
  dataLayer().push({ event, ...params });
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The visitor opted out on this page. Holds even when the choice can't be stored. */
let deniedThisPage = false;
/** Subscriber → whether it has been told. Each is told once. */
const optOutListeners = new Map<() => void, boolean>();

export function hasOptedOut(): boolean {
  if (deniedThisPage) return true;
  try {
    return storage()?.getItem(PRIVACY_CHOICE_KEY) === "denied";
  } catch {
    return false;
  }
}

/**
 * Footer "Your privacy choices": deny all four signals now and on every later page load,
 * then tell everything else that tracks (PostHog, booking attribution, the journey recorder).
 */
export function optOutOfTracking() {
  deniedThisPage = true;
  try {
    storage()?.setItem(PRIVACY_CHOICE_KEY, "denied");
  } catch {
    /* Storage blocked: still deny for this page. */
  }
  gtag("consent", "update", allSignals("denied"));
  for (const listener of [...optOutListeners.keys()]) notify(listener);
}

/** Tell a subscriber once. (It may have been told at subscribe time, or by an earlier click.) */
function notify(listener: () => void) {
  if (optOutListeners.get(listener) !== false) return;
  optOutListeners.set(listener, true);
  try {
    listener();
  } catch {
    /* One subscriber failing must not keep the others tracking. */
  }
}

/**
 * Run `listener` when the visitor opts out. If they already have, it runs once straight away.
 * Returns the unsubscribe function.
 */
export function onOptOut(listener: () => void): () => void {
  optOutListeners.set(listener, false);
  if (hasOptedOut()) notify(listener);
  return () => void optOutListeners.delete(listener);
}

/** Test hook: a fresh page with no subscribers. Stored choices are the test's to clear. */
export function resetConsentForTests() {
  deniedThisPage = false;
  optOutListeners.clear();
}

/** `generate_lead` for a form that the server confirmed. No personal data: form id only. */
export function trackLead(formId: string) {
  pushEvent("generate_lead", { form_id: formId });
}

// The opt-out button's own label and the shape of a well-formed label. Both mirror lib/journey
// (which imports this module, so they can't be imported from there); JourneyRecorder.test
// checks the two agree: a click that isn't recorded in the journey isn't sent either.
const PRIVACY_CHOICES_LABEL = "footer_privacy_choices";
const TRACK_LABEL = /^[a-z0-9_]{1,64}$/;

export type CtaClickEvent = { event: "cta_clicked"; cta_label: string };

/**
 * What to send for a click on a `data-track` element, or `null` to send nothing: no label, a
 * malformed one, the privacy-choices button itself, or a visitor who opted out.
 * No personal data: the label only, never link text, an href or an input value.
 */
export function ctaClickEvent(label: string | null | undefined): CtaClickEvent | null {
  if (typeof label !== "string" || !TRACK_LABEL.test(label)) return null;
  if (label === PRIVACY_CHOICES_LABEL || hasOptedOut()) return null;
  return { event: "cta_clicked", cta_label: label };
}

/** Stable data-track suffix from an offer anchor id: "offer-design-plus" → "design_plus". */
export const trackSlug = (id: string) => id.replace(/^offer-/, "").replace(/[^a-zA-Z0-9]+/g, "_").toLowerCase();

/** Non-booking destinations with a fixed target. Booking targets live in lib/booking. */
const CTA_TARGETS = new Map<string, string>([
  [SCORECARD_URL, "scorecard"],
  [DIAGNOSTIC_URL, "diagnostic_app"],
  ["/", "home"],
]);

/** The intake page, with or without a query string or hash. */
const INTRO_PATH = /^\/intro\/?(?=[?#]|$)/;

function ctaTarget(href: string): string {
  // A booking keeps one target wherever its button points: straight at Calendly, or at the
  // intake page (/intro?offer=<slug>) that leads there.
  const offer = offerForCalendlyUrl(href);
  if (offer) return BOOKING_OFFERS[offer].trackTarget;
  if (INTRO_PATH.test(href)) {
    const query = href.split("#")[0].split("?")[1] ?? "";
    return BOOKING_OFFERS[resolveOffer(new URLSearchParams(query).get("offer"))].trackTarget;
  }
  return CTA_TARGETS.get(href) ?? (trackSlug(href.replace(/^\/+|^#/, "")) || "link");
}

/**
 * `data-track` label for a CTA: `<placement>_<target>`. The target comes from the link's
 * destination, never its wording, so copy edits don't rename events
 * (e.g. hero + Calendly 30-min → "hero_book_call"). Pass `target` to name it yourself.
 */
export function ctaTrack(placement: string, href: string, target?: string) {
  return `${placement}_${target ?? ctaTarget(href)}`;
}

// ---- Booking dedupe ----

/** Without a booking id, the same booking type counts once per browser per 24 hours. */
export const BOOKING_GUARD_MS = 24 * 60 * 60 * 1000;
/** Id-keyed guards are kept 90 days, then pruned. */
const BOOKING_ID_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const BOOKING_PREFIX = "ss_booking:";
const UUID_LIKE = /^[A-Za-z0-9-]{8,64}$/;
/** Same-page guard (React Strict Mode runs effects twice; storage may be blocked). */
const pushedThisPage = new Set<string>();

/** Test hook. */
export function resetBookingGuardForTests() {
  pushedThisPage.clear();
}

/**
 * Push `booking_success` once per booking. Calendly's `invitee_uuid` (sent when "Pass event
 * details" is on) is the booking id; without it, fall back to a per-type 24-hour guard.
 * localStorage (not sessionStorage) so a second tab doesn't count it again.
 * Returns whether it pushed.
 */
export function trackBookingOnce(type: string, search: string, now = Date.now()): boolean {
  const raw = new URLSearchParams(search).get("invitee_uuid");
  const id = raw && UUID_LIKE.test(raw) ? raw : null;
  const key = `${BOOKING_PREFIX}${id ? `id:${id}` : `type:${type}`}`;
  if (pushedThisPage.has(key)) return false;

  const s = storage();
  try {
    const prev = s?.getItem(key);
    if (prev) {
      const age = now - Number(prev);
      if (id || age < BOOKING_GUARD_MS) {
        pushedThisPage.add(key);
        return false;
      }
    }
    s?.setItem(key, String(now));
    pruneBookingGuards(s, now);
  } catch {
    /* Storage blocked: count it (better than losing a booking); the page guard still holds. */
  }
  pushedThisPage.add(key);
  pushEvent("booking_success", { booking_type: type, ...(id ? { transaction_id: id } : {}) });
  return true;
}

function pruneBookingGuards(s: Storage | null, now: number) {
  if (!s) return;
  for (let i = s.length - 1; i >= 0; i--) {
    const k = s.key(i);
    if (!k?.startsWith(BOOKING_PREFIX)) continue;
    const ttl = k.startsWith(`${BOOKING_PREFIX}id:`) ? BOOKING_ID_TTL_MS : BOOKING_GUARD_MS;
    if (now - Number(s.getItem(k)) > ttl) s.removeItem(k);
  }
}
