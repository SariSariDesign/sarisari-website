/**
 * Server-side check for a visitor journey sent with a form (see lib/journey for what the
 * browser records). The browser is not trusted: the same allowlists are applied again here,
 * so a crafted request can't store a report URL, free text or an oversized blob.
 *
 * Not wired to an API route yet; the contact and intake routes will call `sanitizeJourney`
 * (or `sanitizeFirstTouchContext` for the context alone).
 */

import { z } from "zod";
import { type FirstTouchContext, REFERRER_ORIGIN_MAX_LENGTH, sanitizeReferrer } from "@/lib/attribution";
import { JOURNEY_MAX_EVENTS, JOURNEY_VERSION, type JourneyPayload, isTrackLabel } from "@/lib/journey";
import { isRecordablePath } from "@/lib/journey-paths";

const MAX_PATH_LENGTH = 128;
const MAX_CLICK_LABELS = 50;
const MAX_CLICK_COUNT = 1000;
/** The largest time a JavaScript Date can hold, in milliseconds. */
const MAX_TIMESTAMP = 8.64e15;

const recordablePath = z.string().max(MAX_PATH_LENGTH).refine(isRecordablePath, "not a recordable path");

/**
 * Where the visit started (lib/attribution `FirstTouchContext`), checked again:
 * - `landing` must be an allowlisted pathname, exactly.
 * - `referrer.origin` must already be a bare public http(s) origin. Anything the browser-side
 *   sanitizer would have changed or dropped (a path, a query string, credentials, a port, an
 *   IP address, a private host) is refused, not repaired.
 * - `referrer.category` is worked out here from the origin; the value sent is ignored.
 */
export const firstTouchContextSchema = z.object({
  landing: recordablePath.optional(),
  referrer: z
    .object({ origin: z.string().max(REFERRER_ORIGIN_MAX_LENGTH) })
    .transform(({ origin }, ctx) => {
      const referrer = sanitizeReferrer(origin);
      if (referrer?.origin === origin) return referrer;
      ctx.addIssue({ code: "custom", message: "not a bare public http(s) origin" });
      return z.NEVER;
    })
    .optional(),
});

// z.object drops unknown keys, so the output holds only what is declared here.
export const journeyPayloadSchema = z.object({
  v: z.literal(JOURNEY_VERSION),
  pages: z
    .array(z.object({ p: recordablePath, at: z.number().int().nonnegative().max(MAX_TIMESTAMP) }))
    .max(JOURNEY_MAX_EVENTS),
  clicks: z
    .record(z.string().refine(isTrackLabel, "not a track label"), z.number().int().nonnegative().max(MAX_CLICK_COUNT))
    .refine((clicks) => Object.keys(clicks).length <= MAX_CLICK_LABELS, "too many click labels"),
  first: firstTouchContextSchema.optional(),
});

/** Cheap size check first, so an oversized request is refused without validating every item in it. */
function isTooLarge(input: unknown): boolean {
  if (!input || typeof input !== "object") return false;
  const { pages, clicks } = input as { pages?: unknown; clicks?: unknown };
  if (Array.isArray(pages) && pages.length > JOURNEY_MAX_EVENTS) return true;
  return !!clicks && typeof clicks === "object" && Object.keys(clicks).length > MAX_CLICK_LABELS;
}

/** Rebuilt with the two known keys only, each present only when it has a value. */
function compactContext(context: z.infer<typeof firstTouchContextSchema>): FirstTouchContext {
  return {
    ...(context.landing ? { landing: context.landing } : {}),
    ...(context.referrer ? { referrer: context.referrer } : {}),
  };
}

/** The context with unknown keys removed, or `null` for anything that isn't a valid one. Never throws. */
export function sanitizeFirstTouchContext(input: unknown): FirstTouchContext | null {
  try {
    const result = firstTouchContextSchema.safeParse(input);
    return result.success ? compactContext(result.data) : null;
  } catch {
    return null;
  }
}

/** The journey with unknown keys removed, or `null` for anything that isn't a valid one. Never throws. */
export function sanitizeJourney(input: unknown): JourneyPayload | null {
  try {
    if (isTooLarge(input)) return null;
    const result = journeyPayloadSchema.safeParse(input);
    if (!result.success) return null;
    const { first, ...journey } = result.data;
    const context = first ? compactContext(first) : {};
    return Object.keys(context).length > 0 ? { ...journey, first: context } : journey;
  } catch {
    return null;
  }
}
