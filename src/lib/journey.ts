/**
 * Visitor journey: the pages a visitor opened and the tracked buttons they clicked, in this
 * tab, so a later enquiry or booking can say how they got there.
 *
 * What is stored is deliberately small and safe:
 * - Pages: the pathname only, and only for pages on a fixed allowlist (lib/journey-paths).
 *   Never a query string, hash, full URL or title. Per-lead report pages (/s/<slug>) and API
 *   routes are not on the list.
 * - Clicks: the element's `data-track` label only (e.g. "hero_book_call"). Never link text,
 *   an href or an input value.
 * - The last 25 events, in sessionStorage: this tab only, gone when the tab closes.
 * - Where the visit started (landing pathname, referring site: lib/attribution) is added
 *   when the journey is sent. It is held in memory only and is never written to sessionStorage.
 *
 * A visitor who used "Your privacy choices" has nothing recorded, and what was recorded
 * before they chose is deleted on the spot.
 */

import { type FirstTouchContext, firstTouchContext } from "@/lib/attribution";
import {
  hasRecordablePaths,
  isRecordablePath,
  recordablePathsVersion,
  resetRecordablePathsForTests,
  setRecordablePaths as setPaths,
} from "@/lib/recordable-paths";
import { hasOptedOut, onOptOut } from "@/lib/tracking";

/** sessionStorage key. Value: `{ v: JOURNEY_VERSION, events: JourneyEvent[] }`. */
export const JOURNEY_KEY = "ss_journey";
/** Bump when the stored shape changes; anything stored under another version is discarded. */
export const JOURNEY_VERSION = 1;
/** Ring buffer size: only the last this-many events are kept. */
export const JOURNEY_MAX_EVENTS = 25;

/** The opt-out button's own label. Its click is never recorded. */
const PRIVACY_CHOICES_LABEL = "footer_privacy_choices";
const TRACK_LABEL = /^[a-z0-9_]{1,64}$/;

export type JourneyEvent = { t: "page"; p: string; at: number } | { t: "click"; l: string; at: number };

/** What a form sends to the server (validated there by lib/journey-schema). */
export type JourneyPayload = {
  v: typeof JOURNEY_VERSION;
  /** Pages in the order they were opened. */
  pages: { p: string; at: number }[];
  /** How many times each tracked label was clicked. */
  clicks: Record<string, number>;
  /**
   * Where the visit started: landing pathname and referring site (lib/attribution). Added
   * from memory when the payload is built. It is never part of what sessionStorage holds, so
   * it does not outlive the page. Left out when there is none.
   */
  first?: FirstTouchContext;
};

// ---- What may be recorded ----

/**
 * Tell the recorder which pathnames it may record (lib/journey-paths `RECORDABLE_PATHS`,
 * handed down by the root layout; see lib/recordable-paths). Until the list arrives nothing
 * is recorded or read.
 */
export function setRecordablePaths(paths: readonly string[]): void {
  setPaths(paths);
}

/** True for a well-formed `data-track` label: lowercase letters, digits and underscores, 1–64 long. */
export const isTrackLabel = (label: unknown): label is string => typeof label === "string" && TRACK_LABEL.test(label);

const isTimestamp = (at: unknown): at is number => Number.isSafeInteger(at) && (at as number) >= 0;

// ---- Storage ----

/**
 * This page's copy of the journey. `null` until first use, when it is filled from
 * sessionStorage. From then on it is the source of truth and sessionStorage is the copy that
 * survives a reload, so blocked or full storage costs persistence, not the journey.
 */
let memory: JourneyEvent[] | null = null;
/** The allowlist version `memory` was last checked against. */
let memoryPathsVersion = -1;
let unsubscribe: (() => void) | null = null;

/** Keep only events this module would have recorded itself, rebuilt with known keys only. */
function cleanEvents(value: unknown): JourneyEvent[] {
  if (!Array.isArray(value)) return [];
  const events: JourneyEvent[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as Record<string, unknown>;
    if (!isTimestamp(e.at)) continue;
    if (e.t === "page" && isRecordablePath(e.p)) events.push({ t: "page", p: e.p, at: e.at });
    else if (e.t === "click" && isTrackLabel(e.l) && e.l !== PRIVACY_CHOICES_LABEL) {
      events.push({ t: "click", l: e.l, at: e.at });
    }
  }
  return events.slice(-JOURNEY_MAX_EVENTS);
}

function loadStored(): JourneyEvent[] {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(JOURNEY_KEY) ?? "null");
    if (!parsed || typeof parsed !== "object") return [];
    const { v, events } = parsed as { v?: unknown; events?: unknown };
    return v === JOURNEY_VERSION ? cleanEvents(events) : [];
  } catch {
    return []; // Storage blocked, no window (server), or corrupt JSON: start empty.
  }
}

/** Delete the journey: memory and sessionStorage. Never throws. */
function clear() {
  memory = [];
  try {
    window.sessionStorage.removeItem(JOURNEY_KEY);
  } catch {
    /* Storage blocked: there was nothing stored to remove. */
  }
}

/**
 * The events to work with, or `null` when there is nothing to work with: on the server, for
 * a visitor who opted out (the journey is deleted), or before the allowlist has arrived.
 */
function current(): JourneyEvent[] | null {
  if (typeof window === "undefined") return null; // Never hold a visitor's journey in server memory.
  // Deleting on opt-out is also done by the subscription; checking here covers an opt-out
  // made in another tab or before this page loaded.
  unsubscribe ??= onOptOut(clear);
  if (hasOptedOut()) {
    clear();
    return null;
  }
  if (!hasRecordablePaths()) return null;
  // The allowlist changed (whichever component handed it over): drop pages no longer on it.
  if (memory && memoryPathsVersion !== recordablePathsVersion()) memory = cleanEvents(memory);
  memoryPathsVersion = recordablePathsVersion();
  memory ??= loadStored();
  return memory;
}

function append(event: JourneyEvent) {
  const events = current();
  if (!events) return;
  memory = [...events, event].slice(-JOURNEY_MAX_EVENTS);
  try {
    window.sessionStorage.setItem(JOURNEY_KEY, JSON.stringify({ v: JOURNEY_VERSION, events: memory }));
  } catch {
    /* Storage blocked or full: the in-memory copy carries on for this page. */
  }
}

// ---- Recording ----

/** Record a page view. Pass the pathname only; anything off the allowlist is ignored. */
export function recordPage(pathname: string): void {
  if (isRecordablePath(pathname)) append({ t: "page", p: pathname, at: Date.now() });
}

/** Record a click on a tracked element by its `data-track` label. Malformed labels are ignored. */
export function recordClick(label: string): void {
  if (isTrackLabel(label) && label !== PRIVACY_CHOICES_LABEL) append({ t: "click", l: label, at: Date.now() });
}

/** The `data-track` label of the clicked element or its nearest tracked ancestor (an icon inside a button). */
export function trackLabelOf(target: EventTarget | null): string | undefined {
  if (typeof Node === "undefined" || !(target instanceof Node)) return undefined;
  const element = target instanceof Element ? target : target.parentElement;
  return element?.closest("[data-track]")?.getAttribute("data-track") ?? undefined;
}

// ---- Reading ----

/** The recorded events, oldest first (a copy). Empty for a visitor who opted out. */
export function readJourney(): JourneyEvent[] {
  return [...(current() ?? [])];
}

/**
 * The journey in the shape forms send: pages in order, clicks counted per label, and where
 * the visit started. `null` when opted out, or when there is nothing at all to send.
 */
export function serializeJourney(): JourneyPayload | null {
  if (hasOptedOut()) return null;
  const events = readJourney();
  const first = firstTouchContext(); // A copy, from memory. Itself empty for an opted-out visitor.
  const hasFirst = Object.keys(first).length > 0;
  if (events.length === 0 && !hasFirst) return null;
  const pages: JourneyPayload["pages"] = [];
  const counts = new Map<string, number>(); // A Map, so a label like "constructor" is just a key.
  for (const e of events) {
    if (e.t === "page") pages.push({ p: e.p, at: e.at });
    else counts.set(e.l, (counts.get(e.l) ?? 0) + 1);
  }
  return { v: JOURNEY_VERSION, pages, clicks: Object.fromEntries(counts), ...(hasFirst ? { first } : {}) };
}

/**
 * Drop this page's copy so the next use re-reads sessionStorage. For a page restored from
 * the back/forward cache: its copy predates whatever the pages after it recorded.
 */
export function refreshJourney(): void {
  memory = null;
}

/** Test hook: a reload starts a fresh JS context. sessionStorage is the test's to clear. */
export function resetJourneyForTests() {
  unsubscribe?.();
  unsubscribe = null;
  memory = null;
  resetRecordablePathsForTests();
}
