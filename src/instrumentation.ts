import type { Instrumentation } from "next";

// Next.js calls this hook when a Server Component, Route Handler, or Server Action throws.
export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
  if (!token || !host) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN / NEXT_PUBLIC_POSTHOG_HOST variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once they are configured",
      );
    }
    return;
  }

  try {
    const { PostHog } = await import("posthog-node");
    const client = new PostHog(token, {
      host,
      flushAt: 1,
      flushInterval: 0,
      requestTimeout: 2000,
      fetchRetryCount: 0,
    });

    // Link the error to the browser's PostHog person when its cookie is present.
    let distinctId: string | undefined;
    const cookieHeader = request.headers.cookie;
    const cookie = Array.isArray(cookieHeader) ? cookieHeader.join(";") : cookieHeader;
    const match = cookie?.match(/ph_phc_[^=]+_posthog=([^;]+)/);
    if (match) {
      try {
        distinctId = JSON.parse(decodeURIComponent(match[1])).distinct_id;
      } catch {
        // ignore malformed cookie
      }
    }

    client.captureException(err, {
      distinctId,
      properties: {
        request_path: request.path,
        request_method: request.method,
      },
    });
    await client.shutdown(3000);
  } catch {
    // Error reporting must never break the app.
  }
};
