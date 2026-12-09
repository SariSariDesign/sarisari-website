"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { recordClick, recordPage, trackLabelOf } from "@/lib/journey";

/**
 * Records the visitor's journey for this tab: each page they open (pathname only, allowlisted
 * pages only) and each tracked button they click (its `data-track` label only). What may be
 * stored, and the opt-out, are decided in lib/journey. Mounted once in the root layout.
 * Renders nothing; everything happens in effects, so server and client render the same HTML.
 */
export function JourneyRecorder() {
  const pathname = usePathname();
  // The last pathname handled, so a re-run of the effect for the same page (React Strict Mode
  // runs effects twice in development) doesn't record it twice.
  const lastPathname = useRef<string | null>(null);

  // First load and every in-site (client-side) navigation.
  useEffect(() => {
    if (pathname === lastPathname.current) return;
    lastPathname.current = pathname;
    if (pathname) recordPage(pathname);
  }, [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const label = trackLabelOf(e.target);
      if (label) recordClick(label);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return null;
}
