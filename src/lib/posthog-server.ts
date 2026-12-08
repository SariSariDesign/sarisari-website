import { PostHog } from "posthog-node";

let client: PostHog | null = null;

/**
 * Server-side PostHog client, shared by the LLM call sites (AI Observability).
 * Server code only: never import this from a client component.
 *
 * Returns null when no project token is configured, so a missing PostHog setup
 * never breaks the request. Callers fall back to the unwrapped provider client.
 * Calls run inside after()/route handlers that are torn down per invocation, so
 * the client sends immediately (flushAt 1) and callers await a caught flush().
 */
export function getPostHogClient(): PostHog | null {
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
  if (!token) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured",
      );
    }
    return null;
  }
  if (!client) {
    client = new PostHog(token, {
      host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
      // Capture prompt and completion text. Set true to exclude $ai_input and $ai_output_choices.
      privacyMode: false,
      flushAt: 1,
      flushInterval: 0,
      requestTimeout: 2000,
      fetchRetryCount: 0,
    });
  }
  return client;
}
