"use client";

import { useEffect, useRef, useState } from "react";
import { intro } from "@/content/site";
import { attributedBookingUrl } from "@/lib/attribution";
import { BOOKING_OFFERS, type OfferSlug } from "@/lib/booking";
import { ctaTrack, onOptOut } from "@/lib/tracking";

declare global {
  interface Window {
    /** Calendly's embed API, defined by its widget.js. Only the one call this site makes. */
    Calendly?: { initInlineWidget(options: { url: string; parentElement: HTMLElement }): void };
  }
}

/** Calendly's official embed script. */
const WIDGET_SRC = "https://assets.calendly.com/assets/external/widget.js";
/** The only origin a booking message is accepted from: the calendar's own frame. */
const CALENDLY_ORIGIN = "https://calendly.com";
const SCHEDULED = "calendly.event_scheduled";
/** Marks the one child of the calendar's parent that React owns (the status line). */
const STATUS_ATTR = "data-calendly-status";

const withQuery = (href: string, query: string) => `${href}${href.includes("?") ? "&" : "?"}${query}`;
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
    const plain = withQuery(calendlyUrl, "hide_gdpr_banner=1");
    let active = true;
    /** The URL the calendar on screen was started with. */
    let shown: string | null = null;

    // Calendly adds its own nodes to the parent. Take those out; the status line is React's.
    // (Told apart by attribute, not by ref: React empties refs before an effect's cleanup runs.)
    const clear = () => {
      for (const child of [...el.children]) if (!child.hasAttribute(STATUS_ATTR)) child.remove();
    };
    const start = () => {
      if (!active) return;
      const calendly = window.Calendly;
      if (typeof calendly?.initInlineWidget !== "function") return setStatus("failed");
      const url = attributedBookingUrl(plain);
      try {
        clear();
        calendly.initInlineWidget({ url, parentElement: el });
      } catch {
        return setStatus("failed");
      }
      shown = url;
      setStatus("ready");
    };

    let script: HTMLScriptElement | null = null;
    const fail = () => {
      script?.remove(); // So a later visit to this page tries again rather than waiting on a dead script.
      if (active) setStatus("failed");
    };

    if (typeof window.Calendly?.initInlineWidget === "function") {
      start();
    } else {
      script = document.querySelector<HTMLScriptElement>(`script[src="${WIDGET_SRC}"]`);
      if (!script) {
        script = document.createElement("script");
        script.src = WIDGET_SRC;
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", start);
      script.addEventListener("error", fail);
    }

    // "Your privacy choices" while a tagged calendar is showing: start it again, plain.
    const unsubscribe = onOptOut(() => {
      if (shown && shown !== attributedBookingUrl(plain)) start();
    });

    return () => {
      active = false;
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
    <div className="flex flex-col gap-4">
      <div
        ref={parent}
        className={`calendly-inline-widget w-full rounded border border-neutral-300 bg-white ${
          status === "failed" ? "" : "h-[720px] min-h-[720px]"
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
        className="self-start text-body-s text-primary-400 underline"
      >
        {intro.fallback}
      </a>
    </div>
  );
}
