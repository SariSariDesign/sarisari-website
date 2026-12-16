import posthog from "posthog-js";
import { applyPostHogConsent } from "@/lib/posthog-consent";
import { isProductionHost } from "@/lib/tracking";

// Leave missing tokens unset and leave the client uninitialized rather than passing an empty or placeholder key.
const rawToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const token = rawToken?.trim();

// Previews and localhost never send to PostHog, same rule as GTM: production hostnames only.
if (!token) {
  if (process.env.NODE_ENV === "development") {
    console.error("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured");
  }
} else if (isProductionHost(window.location.hostname)) {
  posthog.init(token, {
    api_host: "/ingest",
    ui_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.includes("eu.") ? "https://eu.posthog.com" : "https://us.posthog.com", // The PostHog app for your region
    // Include the defaults option as required by PostHog
    defaults: "2026-08-30",
    // Enables capturing unhandled exceptions via Error Tracking
    capture_exceptions: true,
    // Turn on debug in development mode
    debug: process.env.NODE_ENV === "development",
  });
  // "Your privacy choices" turns PostHog off too: now if already chosen, or when chosen later.
  applyPostHogConsent(posthog);
}
