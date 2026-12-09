import { onOptOut } from "@/lib/tracking";

/** The one PostHog method consent needs, so tests can pass a stand-in. */
type PostHogClient = { opt_out_capturing: () => void };

/**
 * Make PostHog honour the footer's "Your privacy choices". Call once, right after
 * `posthog.init`: capturing is turned off straight away for a visitor who already opted out
 * (`onOptOut` runs a late subscriber at once), and at the moment a visitor opts out later.
 * Returns the unsubscribe function.
 */
export function applyPostHogConsent(client: PostHogClient): () => void {
  return onOptOut(() => client.opt_out_capturing());
}
