"use client";

import { useEffect, useRef, useState } from "react";
import { intro } from "@/content/site";
import { UTM_KEYS, attributedBookingUrl } from "@/lib/attribution";
import { BOOKING_OFFERS, type OfferSlug } from "@/lib/booking";
import { ctaTrack, hasOptedOut, onOptOut } from "@/lib/tracking";

declare global {
  interface Window {
    /** Calendly's embed API, defined by its widget.js. Only the one call this site makes. */
    Calendly?: { initInlineWidget(options: { url: string; parentElement: HTMLElement; resize?: boolean }): void };
  }
}

/** Calendly's official embed script. */
const WIDGET_SRC = "https://assets.calendly.com/assets/external/widget.js";
/** The only origin a booking message is accepted from: the calendar's own frame. */
const CALENDLY_ORIGIN = "https://calendly.com";
const SCHEDULED = "calendly.event_scheduled";
/** Marks the one child of the calendar's parent that React owns (the status line). */
const STATUS_ATTR = "data-calendly-status";

/** Set on the script tag once it has loaded, for a later visit to this page that finds it there. */
const LOADED_ATTR = "data-calendly-loaded";

const withQuery = (href: string, query: string) => `${href}${href.includes("?") ? "&" : "?"}${query}`;

/**
 * Add Calendly's script to the page. Its outcome is recorded on the tag itself, whether or not
 * a calendar is still mounted to hear it: a loaded tag is marked, a failed one is taken away so
 * the next visit to the page tries again instead of waiting on a dead script.
 */
function addWidgetScript(): HTMLScriptElement {
  const script = document.createElement("script");
  script.src = WIDGET_SRC;
  script.async = true;
  script.addEventListener("load", () => script.setAttribute(LOADED_ATTR, ""));
  script.addEventListener("error", () => script.remove());
  document.head.appendChild(script);
  return script;
}

/**
 * Query keys Calendly's widget.js copies from the embedding page's address into the calendar's
 * URL when the URL it is given lacks them (observed against widget.js sha256 718ec5e8…a83e):
 * the five UTM tags and salesforce_uuid. The only way to keep them out of the calendar is for
 * the address not to hold them while the widget starts.
 */
const HOST_COPIED_KEYS: readonly string[] = [...UTM_KEYS, "salesforce_uuid"];

/**
 * Run `start` (the call into Calendly's widget) with none of HOST_COPIED_KEYS in the address
 * bar, so the calendar gets exactly the URL this site built and nothing inherited. Other query
 * keys, the hash and the history entry's state are kept, so the router is undisturbed.
 *
 * `restore` puts the address back afterwards (a visitor who allows tracking keeps their link
 * as it was); an opted-out visitor's address stays clean. Fails closed: if the address holds
 * such a key and cannot be cleaned, `start` is not run and this returns false.
 */
function startWithCleanAddress(start: () => void, restore: boolean): boolean {
  const before = new URL(window.location.href);
  if (!HOST_COPIED_KEYS.some((key) => before.searchParams.has(key))) {
    start();
    return true;
  }
  const state: unknown = window.history.state;
  const original = `${before.pathname}${before.search}${before.hash}`;
  const clean = new URL(before);
  for (const key of HOST_COPIED_KEYS) clean.searchParams.delete(key);
  try {
    window.history.replaceState(state, "", `${clean.pathname}${clean.search}${clean.hash}`);
  } catch {
    return false;
  }
  try {
    if (HOST_COPIED_KEYS.some((key) => new URLSearchParams(window.location.search).has(key))) return false;
    start();
    return true;
  } finally {
    if (restore) {
      try {
        window.history.replaceState(state, "", original);
      } catch {
        /* Left clean: nothing is leaked by that. */
      }
    }
  }
}
const assign = (path: string) => window.location.assign(path);

type Status = "loading" | "ready" | "failed";

/**
 * The offer's Calendly calendar, embedded in the page, with an always-visible link to the same
 * calendar on calendly.com in case the embed doesn't load.
 *
 * The calendar's URL carries the visitor's first-touch campaign tags (five UTM keys, see
 * lib/attribution) and nothing else about them: no prefill, no name, no email. A visitor who
 * used "Your privacy choices" gets the plain URL; if they choose it while the calendar is
 * showing, the calendar is started again without the tags.
 *
 * When Calendly's frame reports a booking, the visitor goes to the offer's thank-you page.
 * The destination is this site's own path for the offer: nothing in the message is followed.
 */
export function CalendlyInline({
  offer,
  navigate = assign,
}: {
  offer: OfferSlug;
  /** Where a booking sends the top-level window. Replaceable in tests. */
  navigate?: (path: string) => void;
}) {
  const parent = useRef<HTMLDivElement>(null);
  const navigated = useRef(false);
  const [status, setStatus] = useState<Status>("loading");
  const { calendlyUrl, thankYouPath } = BOOKING_OFFERS[offer];

  // Load Calendly's script (once per page) and start the calendar inside `parent`.
  useEffect(() => {
    const el = parent.current;
    if (!el) return;
    const container: HTMLElement = el; // Narrowed copy, for the hoisted `start` below.
    const plain = withQuery(calendlyUrl, "hide_gdpr_banner=1&hide_event_type_details=1");
    let active = true;
    /** The URL the calendar on screen was started with. */
    let shown: string | null = null;

    // Calendly adds its own nodes to the parent. Take those out; the status line is React's.
    // (Told apart by attribute, not by ref: React empties refs before an effect's cleanup runs.)
    const clear = () => {
      for (const child of [...el.children]) if (!child.hasAttribute(STATUS_ATTR)) child.remove();
    };
    // The widget queues a call made while the page is still loading and runs it later, beyond
    // our reach, with the consent and address of that later moment. So it is not called until
    // the document is ready; this waits, once, and is cancelled by the cleanup below.
    let waitingForDocument = false;
    const onDocumentReady = () => {
      waitingForDocument = false;
      start();
    };
    function start() {
      if (!active) return;
      if (document.readyState === "loading") {
        if (!waitingForDocument) {
          waitingForDocument = true;
          document.addEventListener("DOMContentLoaded", onDocumentReady, { once: true });
        }
        return; // Consent and URL are read when the document is ready, not now.
      }
      const calendly = window.Calendly;
      if (typeof calendly?.initInlineWidget !== "function") return setStatus("failed");
      const url = attributedBookingUrl(plain); // Before the address is cleaned: first touch may still be read from it.
      try {
        clear();
        const started = startWithCleanAddress(
          () => calendly.initInlineWidget({ url, parentElement: container, resize: true }),
          !hasOptedOut(),
        );
        if (!started) return setStatus("failed");
      } catch {
        return setStatus("failed");
      }
      shown = url;
      setStatus("ready");
    }

    let script: HTMLScriptElement | null = null;
    const fail = () => {
      if (active) setStatus("failed");
    };

    if (typeof window.Calendly?.initInlineWidget === "function") {
      start();
    } else {
      script = document.querySelector<HTMLScriptElement>(`script[src="${WIDGET_SRC}"]`) ?? addWidgetScript();
      // Already finished loading (on an earlier visit to this page): its events won't fire again.
      if (script.hasAttribute(LOADED_ATTR)) start();
      else {
        script.addEventListener("load", start);
        script.addEventListener("error", fail);
      }
    }

    // "Your privacy choices" while a tagged calendar is showing: start it again, plain.
    const unsubscribe = onOptOut(() => {
      if (shown && shown !== attributedBookingUrl(plain)) start();
    });

    return () => {
      active = false;
      document.removeEventListener("DOMContentLoaded", onDocumentReady);
      script?.removeEventListener("load", start);
      script?.removeEventListener("error", fail);
      unsubscribe();
      clear();
    };
  }, [calendlyUrl]);

  // A booking made in the calendar: go to the offer's thank-you page.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (navigated.current || event.origin !== CALENDLY_ORIGIN) return;
      // Looked up now, not remembered: Calendly's frame is replaced when the calendar restarts.
      const frame = parent.current?.querySelector("iframe");
      if (!frame?.contentWindow || event.source !== frame.contentWindow) return;
      const data: unknown = event.data;
      if (typeof data !== "object" || data === null || Array.isArray(data)) return;
      if ((data as { event?: unknown }).event !== SCHEDULED) return;
      navigated.current = true;
      navigate(thankYouPath); // Never a URL from the message.
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [navigate, thankYouPath]);

  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-col gap-4">
      <div
        ref={parent}
        className={`calendly-inline-widget w-full rounded border border-neutral-300 bg-white ${
          status === "failed" ? "" : "min-h-80 md:min-h-[560px]"
        }`}
        data-auto-load="false"
        aria-busy={status === "loading"}
      >
        {status !== "ready" && (
          <p role="status" className="p-6 text-body text-neutral-700" {...{ [STATUS_ATTR]: "" }}>
            {status === "failed" ? intro.failed : intro.loading}
          </p>
        )}
      </div>
      <a
        href={calendlyUrl}
        target="_blank"
        rel="noopener noreferrer"
        data-track={ctaTrack("intro_fallback", calendlyUrl)}
        className="self-center text-body-s text-neutral-700"
      >
        {intro.fallbackLead} <span className="underline underline-offset-2">{intro.fallbackLink}</span>
      </a>
    </div>
  );
}
