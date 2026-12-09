/**
 * The browser's copy of the page allowlist: the pathnames that may be recorded in a visitor
 * journey or kept as a first-touch landing page.
 *
 * The list itself lives in lib/journey-paths, which the browser must not import (it would
 * pull every page's copy and case study into every page's JavaScript). The root layout
 * passes it to the client components as a prop, and they hand it over here. Until it arrives
 * no path is allowed, so nothing is recorded.
 */

let recordable: ReadonlySet<string> | null = null;
let version = 0;

/** Hand over the allowlist (lib/journey-paths `RECORDABLE_PATHS`). Returns whether it changed. */
export function setRecordablePaths(paths: readonly string[]): boolean {
  const next = new Set(paths);
  const known = recordable;
  if (known && known.size === next.size && paths.every((path) => known.has(path))) return false;
  recordable = next;
  version += 1;
  return true;
}

/** Goes up each time the allowlist changes, so anything holding paths knows to re-check them. */
export const recordablePathsVersion = (): number => version;

/** Whether the allowlist has arrived. */
export const hasRecordablePaths = (): boolean => recordable !== null;

/** True only for an exact pathname on the allowlist: no query string, hash, trailing slash or full URL. */
export const isRecordablePath = (pathname: unknown): pathname is string =>
  typeof pathname === "string" && recordable !== null && recordable.has(pathname);

/** Test hook: a fresh page, before the layout's list has arrived. */
export function resetRecordablePathsForTests() {
  recordable = null;
  version += 1;
}
