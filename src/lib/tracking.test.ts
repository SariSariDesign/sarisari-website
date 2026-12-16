import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BOOKING_GUARD_MS,
  CONSENT_DENIED_REGIONS,
  GTM_ID,
  PRIVACY_CHOICE_KEY,
  ctaClickEvent,
  ctaTrack,
  isProductionHost,
  optOutOfTracking,
  resetBookingGuardForTests,
  resetConsentForTests,
  runTrackingBoot,
  trackBookingOnce,
  trackingBootScript,
} from "./tracking";

type Entry = unknown;
type FakeWindow = {
  dataLayer?: Entry[];
  gtag?: unknown;
  localStorage: Storage;
  location: { hostname: string; search: string; pathname: string; hash: string };
  history: { state: unknown; replaceState: (s: unknown, t: string, url: string) => void };
};

/** Runs the real boot script against a fake window so we can choose the hostname. */
function boot(hostname: string, opts: { stored?: string; search?: string } = {}) {
  document.head.innerHTML = "<script></script>";
  const store = new Map<string, string>();
  if (opts.stored) store.set(PRIVACY_CHOICE_KEY, opts.stored);
  const replaced: string[] = [];
  const w: FakeWindow = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    } as Storage,
    location: { hostname, search: opts.search ?? "", pathname: "/thank-you/call", hash: "" },
    history: { state: null, replaceState: (_s, _t, url) => void replaced.push(url) },
  };
  runTrackingBoot(w, document);
  const gtmScript = document.querySelector<HTMLScriptElement>('script[src*="googletagmanager.com/gtm.js"]');
  // gtag pushes `arguments` objects; normalise them to arrays.
  const layer = (w.dataLayer ?? []).map((e) =>
    Object.prototype.toString.call(e) === "[object Arguments]" ? Array.from(e as ArrayLike<unknown>) : e,
  );
  return { layer, gtmScript, replaced };
}

const EVERY_SIGNAL = ["ad_storage", "ad_user_data", "ad_personalization", "analytics_storage"];

describe("consent defaults", () => {
  it("run before GTM loads, region-scoped to the EEA, UK and CH", () => {
    const { layer } = boot("www.sarisari.design");
    const regional = layer[0] as unknown[];
    expect(regional[0]).toBe("consent");
    expect(regional[1]).toBe("default");
    const regionalParams = regional[2] as Record<string, unknown>;
    for (const s of EVERY_SIGNAL) expect(regionalParams[s]).toBe("denied");
    expect(regionalParams.region).toEqual([...CONSENT_DENIED_REGIONS]);

    const global = layer[1] as unknown[];
    expect(global.slice(0, 2)).toEqual(["consent", "default"]);
    const globalParams = global[2] as Record<string, unknown>;
    for (const s of EVERY_SIGNAL) expect(globalParams[s]).toBe("granted");
    expect(globalParams.region).toBeUndefined();

    const gtmStart = layer.findIndex((e) => (e as { event?: string }).event === "gtm.js");
    expect(gtmStart).toBeGreaterThan(1);
    // No wait_for_update: nothing answers consent asynchronously.
    expect(JSON.stringify(layer)).not.toContain("wait_for_update");
  });

  it("lists the EU 27, the rest of the EEA, the UK and Switzerland, and nothing else", () => {
    expect(CONSENT_DENIED_REGIONS).toHaveLength(32);
    for (const code of ["DE", "FR", "IE", "IS", "LI", "NO", "GB", "CH"]) {
      expect(CONSENT_DENIED_REGIONS).toContain(code);
    }
    expect(CONSENT_DENIED_REGIONS).not.toContain("US");
    expect(CONSENT_DENIED_REGIONS).not.toContain("UK"); // Google expects GB
  });

  it("still sets consent defaults on preview and localhost", () => {
    const { layer } = boot("localhost");
    expect((layer[0] as unknown[]).slice(0, 2)).toEqual(["consent", "default"]);
  });
});

describe("GTM hostname gate", () => {
  it.each(["www.sarisari.design", "sarisari.design", "WWW.SARISARI.DESIGN"])("loads on %s", (host) => {
    const { gtmScript, layer } = boot(host);
    expect(gtmScript?.src).toBe(`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`);
    expect(layer.some((e) => (e as { event?: string }).event === "gtm.js")).toBe(true);
  });

  it.each([
    "sarisari-website-git-feat-x-sari-sari-design-2ef0c82d.vercel.app",
    "sarisari-website.vercel.app",
    "localhost",
    "127.0.0.1",
    "activation-diagnostic.sarisari.design",
    "sarisari.design.evil.example",
  ])("does not load on %s", (host) => {
    const { gtmScript, layer } = boot(host);
    expect(gtmScript).toBeNull();
    expect(layer.some((e) => (e as { event?: string }).event === "gtm.js")).toBe(false);
  });

  it("isProductionHost matches only the two production hosts", () => {
    expect(isProductionHost("www.sarisari.design")).toBe(true);
    expect(isProductionHost("sarisari.design")).toBe(true);
    expect(isProductionHost("preview.sarisari.design")).toBe(false);
  });

  it("the inline script is self-contained and calls the same code", () => {
    const src = trackingBootScript();
    expect(src.startsWith("(function(w,d){")).toBe(true);
    expect(src).toContain(GTM_ID);
    expect(src).not.toMatch(/\bimport\b|\brequire\(/);
  });
});

describe("privacy choices opt-out", () => {
  beforeEach(() => {
    localStorage.clear();
    (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  });

  it("stores the choice and updates consent to denied for all four signals", () => {
    optOutOfTracking();
    expect(localStorage.getItem(PRIVACY_CHOICE_KEY)).toBe("denied");
    const last = Array.from(
      (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer.at(-1) as ArrayLike<unknown>,
    );
    expect(last.slice(0, 2)).toEqual(["consent", "update"]);
    for (const s of EVERY_SIGNAL) expect((last[2] as Record<string, string>)[s]).toBe("denied");
  });

  it("is re-applied on load, after the defaults and before GTM", () => {
    const { layer } = boot("www.sarisari.design", { stored: "denied" });
    const update = layer.findIndex((e) => Array.isArray(e) && e[0] === "consent" && e[1] === "update");
    const gtm = layer.findIndex((e) => (e as { event?: string }).event === "gtm.js");
    expect(update).toBe(2);
    expect(gtm).toBeGreaterThan(update);
    for (const s of EVERY_SIGNAL) expect(((layer[update] as unknown[])[2] as Record<string, string>)[s]).toBe("denied");
  });

  it("adds no update when the visitor hasn't opted out", () => {
    const { layer } = boot("www.sarisari.design");
    expect(layer.some((e) => Array.isArray(e) && e[1] === "update")).toBe(false);
  });
});

describe("Calendly personal data in the URL", () => {
  it("is removed before GTM loads; ids and UTMs stay", () => {
    const { replaced } = boot("www.sarisari.design", {
      search:
        "?invitee_uuid=abc12345&invitee_full_name=Ada+L&invitee_email=ada%40x.com&answer_1=hi&utm_source=google",
    });
    expect(replaced).toEqual(["/thank-you/call?invitee_uuid=abc12345&utm_source=google"]);
  });

  it("leaves clean URLs alone", () => {
    expect(boot("www.sarisari.design", { search: "?utm_source=x" }).replaced).toEqual([]);
  });
});

describe("booking_success dedupe", () => {
  const bookings = () =>
    ((window as unknown as { dataLayer: Record<string, unknown>[] }).dataLayer ?? []).filter(
      (e) => e.event === "booking_success",
    );

  beforeEach(() => {
    localStorage.clear();
    resetBookingGuardForTests();
    (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  });
  afterEach(() => resetBookingGuardForTests());

  it("fires once with the type, and not again on reload or in a second tab", () => {
    const t0 = 1_000_000;
    expect(trackBookingOnce("the-audit", "", t0)).toBe(true);
    expect(bookings()).toEqual([{ event: "booking_success", booking_type: "the-audit" }]);
    expect(trackBookingOnce("the-audit", "", t0)).toBe(false); // same page (Strict Mode / re-render)
    resetBookingGuardForTests(); // reload / new tab: only localStorage survives
    expect(trackBookingOnce("the-audit", "", t0 + 60_000)).toBe(false);
    expect(bookings()).toHaveLength(1);
  });

  it("counts a later booking of the same type once the 24-hour guard expires", () => {
    trackBookingOnce("call", "", 0);
    resetBookingGuardForTests();
    expect(trackBookingOnce("call", "", BOOKING_GUARD_MS + 1)).toBe(true);
    expect(bookings()).toHaveLength(2);
  });

  it("uses Calendly's invitee_uuid as the booking id when present", () => {
    expect(trackBookingOnce("call", "?invitee_uuid=aaaa-1111-bbbb", 0)).toBe(true);
    resetBookingGuardForTests();
    expect(trackBookingOnce("call", "?invitee_uuid=aaaa-1111-bbbb", 10 * BOOKING_GUARD_MS)).toBe(false);
    resetBookingGuardForTests();
    expect(trackBookingOnce("call", "?invitee_uuid=cccc-2222-dddd", 1)).toBe(true); // a second booking, same day
    expect(bookings().map((e) => e.transaction_id)).toEqual(["aaaa-1111-bbbb", "cccc-2222-dddd"]);
  });

  it("different booking types each count", () => {
    trackBookingOnce("the-audit", "", 0);
    trackBookingOnce("design-plus", "", 0);
    expect(bookings().map((e) => e.booking_type)).toEqual(["the-audit", "design-plus"]);
  });
});

describe("cta_clicked", () => {
  beforeEach(() => {
    localStorage.clear();
    resetConsentForTests();
    (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  });
  afterEach(() => resetConsentForTests());

  it("fires with the label, and nothing else", () => {
    expect(ctaClickEvent("hero_book_call")).toEqual({ event: "cta_clicked", cta_label: "hero_book_call" });
  });

  it("returns null once the visitor has opted out", () => {
    optOutOfTracking();
    expect(ctaClickEvent("hero_book_call")).toBeNull();
  });

  it("returns null for a visitor who opted out on an earlier page", () => {
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    expect(ctaClickEvent("hero_book_call")).toBeNull();
  });

  it("returns null for the privacy-choices button's own label", () => {
    expect(ctaClickEvent("footer_privacy_choices")).toBeNull();
  });

  it.each([undefined, null, "", "Bad Label", "a@b.com", "x".repeat(65)])("returns null for a missing or malformed label: %s", (label) => {
    expect(ctaClickEvent(label)).toBeNull();
  });
});

describe("data-track labels", () => {
  it("come from the destination, not the wording", () => {
    expect(ctaTrack("hero", "https://calendly.com/sarisari/30min")).toBe("hero_book_call");
    expect(ctaTrack("pricing", "https://calendly.com/sarisari/the-audit")).toBe("pricing_book_audit");
    expect(ctaTrack("hero", "/scorecard-preview")).toBe("hero_scorecard");
    expect(ctaTrack("offer_card", "/services/retainers")).toBe("offer_card_services_retainers");
    expect(ctaTrack("start_hero", "#pricing")).toBe("start_hero_pricing");
  });

  it.each([
    ["https://calendly.com/sarisari/30min", "nav_book_call"],
    ["https://calendly.com/sarisari/the-audit", "nav_book_audit"],
    ["https://calendly.com/sarisari/sari-sari-activation-sprint-intro-call", "nav_book_diagnostic"],
    ["https://calendly.com/sarisari/design-plus", "nav_book_design_plus"],
    ["https://calendly.com/sarisari/the-design-partner", "nav_book_design_partner"],
  ])("labels the Calendly link %s as %s", (href, label) => {
    expect(ctaTrack("nav", href)).toBe(label);
  });

  it("labels a Calendly link the same with campaign tags on it", () => {
    expect(ctaTrack("hero", "https://calendly.com/sarisari/the-audit?utm_source=google")).toBe("hero_book_audit");
  });

  it("labels the intake page like the booking it leads to", () => {
    expect(ctaTrack("hero", "/intro")).toBe("hero_book_call");
    expect(ctaTrack("footer_cta", "/intro")).toBe("footer_cta_book_call");
    expect(ctaTrack("pricing", "/intro?offer=the-audit")).toBe("pricing_book_audit");
    expect(ctaTrack("pricing", "/intro?offer=the-diagnostic")).toBe("pricing_book_diagnostic");
    expect(ctaTrack("pricing", "/intro?offer=design-plus")).toBe("pricing_book_design_plus");
    expect(ctaTrack("pricing", "/intro?offer=the-design-partner")).toBe("pricing_book_design_partner");
    expect(ctaTrack("pricing", "/intro?offer=call")).toBe("pricing_book_call");
    expect(ctaTrack("pricing", "/intro?utm_source=x&offer=the-audit#top")).toBe("pricing_book_audit");
  });

  it("labels the intake page as the intro call when the offer is unknown", () => {
    expect(ctaTrack("pricing", "/intro?offer=nope")).toBe("pricing_book_call");
    expect(ctaTrack("pricing", "/intro?offer=")).toBe("pricing_book_call");
    expect(ctaTrack("pricing", "/intro?offer=constructor")).toBe("pricing_book_call");
  });

  it("does not mistake other paths for the intake page", () => {
    expect(ctaTrack("nav", "/introduction")).toBe("nav_introduction");
    expect(ctaTrack("nav", "/intro/more")).toBe("nav_intro_more");
  });

  it("keeps the other destinations' labels", () => {
    expect(ctaTrack("thank_you", "/")).toBe("thank_you_home");
    expect(ctaTrack("nav", "https://activation-diagnostic.sarisari.design/")).toBe("nav_diagnostic_app");
    expect(ctaTrack("nav", "")).toBe("nav_link");
  });

  it("takes an explicit target over the link's destination", () => {
    expect(ctaTrack("hero", "/intro?offer=the-audit", "book_call")).toBe("hero_book_call");
    expect(ctaTrack("hero", "https://calendly.com/sarisari/30min", "custom")).toBe("hero_custom");
  });
});
