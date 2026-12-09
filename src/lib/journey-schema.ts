/**
 * Server-side check for a visitor journey sent with a form (see lib/journey for what the
 * browser records). The browser is not trusted: the same allowlists are applied again here,
 * so a crafted request can't store a report URL, free text or an oversized blob.
 *
 * Not wired to an API route yet; the contact and intake routes will call `sanitizeJourney`.
 */

import { z } from "zod";
import { JOURNEY_MAX_EVENTS, JOURNEY_VERSION, type JourneyPayload, isTrackLabel } from "@/lib/journey";
import { isRecordablePath } from "@/lib/journey-paths";

const MAX_PATH_LENGTH = 128;
const MAX_CLICK_LABELS = 50;
const MAX_CLICK_COUNT = 1000;
/** The largest time a JavaScript Date can hold, in milliseconds. */
const MAX_TIMESTAMP = 8.64e15;

// z.object drops unknown keys, so the output holds only what is declared here.
export const journeyPayloadSchema = z.object({
  v: z.literal(JOURNEY_VERSION),
  pages: z
    .array(
      z.object({
        p: z.string().max(MAX_PATH_LENGTH).refine(isRecordablePath, "not a recordable path"),
        at: z.number().int().nonnegative().max(MAX_TIMESTAMP),
      }),
    )
    .max(JOURNEY_MAX_EVENTS),
  clicks: z
    .record(z.string().refine(isTrackLabel, "not a track label"), z.number().int().nonnegative().max(MAX_CLICK_COUNT))
    .refine((clicks) => Object.keys(clicks).length <= MAX_CLICK_LABELS, "too many click labels"),
});

/** Cheap size check first, so an oversized request is refused without validating every item in it. */
function isTooLarge(input: unknown): boolean {
  if (!input || typeof input !== "object") return false;
  const { pages, clicks } = input as { pages?: unknown; clicks?: unknown };
  if (Array.isArray(pages) && pages.length > JOURNEY_MAX_EVENTS) return true;
  return !!clicks && typeof clicks === "object" && Object.keys(clicks).length > MAX_CLICK_LABELS;
}

/** The journey with unknown keys removed, or `null` for anything that isn't a valid one. Never throws. */
export function sanitizeJourney(input: unknown): JourneyPayload | null {
  try {
    if (isTooLarge(input)) return null;
    const result = journeyPayloadSchema.safeParse(input);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
