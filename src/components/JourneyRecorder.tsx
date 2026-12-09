"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { recordClick, recordPage, refreshJourney, setRecordablePaths, trackLabelOf } from "@/lib/journey";

/**
 * Records the visitor's journey for this tab: each page they open (pathname only, allowlisted
 * pages only) and each tracked button they click (its `data-track` label only). What may be
 * stored, and the opt-out, are decided in lib/journey. Mounted once in the root layout, which
 * passes the page allowlist (lib/journey-paths `RECORDABLE_PATHS`) as `paths`.
 * Renders nothing; everything happens in effects, so server and client render the same HTML.
 */
export function JourneyRecorder({ paths }: { paths: readonly string[] }) {
  const pathname = usePathname();
  // The last pathname handled, so a re-run of the effect for the same page (React Strict Mode
  // runs effects twice in development) doesn't record it twice.
  const lastPathname = useRef<string | null>(null);

  // First, so the allowlist is in place before the first page is recorded below.
  useEffect(() => setRecordablePaths(paths), [paths]);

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
    // Back/forward cache: this page's copy of the journey is older than what is stored.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) refreshJourney();
    };
    document.addEventListener("click", onClick);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  return null;
}
