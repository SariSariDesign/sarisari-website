"use client";

import { useEffect } from "react";
import { attributedBookingUrl, captureFirstTouch, clearFirstTouch, isBookingUrl } from "@/lib/attribution";
import { setRecordablePaths } from "@/lib/recordable-paths";
import { onOptOut } from "@/lib/tracking";

/** A left click (and Enter), a middle click, and the right-click menu's "open in new tab". */
const EVENTS = ["click", "auxclick", "contextmenu"] as const;

/** The tagged URL this component last wrote to a link, to tell its own edit from a re-render's. */
const tagged = new WeakMap<HTMLAnchorElement, string>();

/** The link's plain URL: the one remembered when it was tagged, else what it says now. */
function plainHref(link: HTMLAnchorElement): string {
  const remembered = link.dataset.bookingHref;
  // If the href is no longer the one written here, the page re-rendered it: trust the page.
  return remembered && tagged.get(link) === link.href ? remembered : link.href;
}

function setHref(link: HTMLAnchorElement, plain: string, next: string) {
  if (next === plain) {
    // Nothing to add (untagged or opted-out visitor): the link is exactly as the page wrote it.
    if (link.href !== plain) link.href = plain;
    delete link.dataset.bookingHref;
    tagged.delete(link);
  } else if (link.href !== next) {
    link.dataset.bookingHref = plain; // So an opt-out later restores the plain link.
    link.href = next;
    tagged.set(link, link.href);
  }
}

/**
 * Adds the visitor's campaign tags to a Calendly link at the moment it is used, for every
 * booking link on the site. Mounted once in the root layout, which passes the page
 * allowlist (lib/journey-paths `RECORDABLE_PATHS`) as `paths`. Renders nothing.
 *
 * It listens on `window` in the bubble phase, so it runs after Google Tag Manager's own click
 * listeners on `document`: on the first click analytics sees the plain link, and the browser
 * opens the tagged one. The link stays tagged afterwards (five UTM keys only), so a repeat
 * click on the same link reports the tagged URL. Untagged and opted-out visitors get exactly
 * the link in the page's HTML.
 */
export function BookingAttribution({ paths }: { paths: readonly string[] }) {
  // Remember how the visit started (the landing URL's tags, the landing page, the referring
  // site) before in-site navigation drops them. The allowlist goes in first: the landing page
  // is only kept if it is on it.
  useEffect(() => {
    setRecordablePaths(paths);
    captureFirstTouch();
  }, [paths]);

  useEffect(() => {
    const tag = (e: Event) => {
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      const plain = plainHref(link);
      if (!isBookingUrl(plain)) return;
      setHref(link, plain, attributedBookingUrl(plain));
    };

    // "Your privacy choices": forget the tags and put every tagged link back at once. From then on
    // attributedBookingUrl returns the plain link, so nothing is tagged again.
    const restoreAll = () => {
      clearFirstTouch();
      for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-booking-href]")) {
        const plain = plainHref(link);
        setHref(link, plain, plain);
      }
    };

    for (const type of EVENTS) window.addEventListener(type, tag);
    const unsubscribe = onOptOut(restoreAll);
    return () => {
      for (const type of EVENTS) window.removeEventListener(type, tag);
      unsubscribe();
    };
  }, []);

  return null;
}
