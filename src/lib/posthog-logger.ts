import { SeverityNumber, type AnyValueMap, type Logger } from "@opentelemetry/api-logs";
import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";

/**
 * Dedicated PostHog logger. Server code only (Node.js runtime): never import it
 * from a client component.
 *
 * Only the lines emitted through logToPostHog() leave the app. The app's existing
 * console.* output is not routed here. Never put secrets, request bodies or user
 * data (emails, names) in a line's attributes.
 *
 * The LoggerProvider is built lazily on first use and the logger is taken from it
 * directly (not from the global logs API), so a missing PostHog configuration
 * never breaks boot and the global provider is never involved.
 */

type Level = "info" | "warn" | "error";

const SEVERITY: Record<Level, SeverityNumber> = {
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
};

let provider: LoggerProvider | null = null;
let logger: Logger | null = null;
let warned = false;

function getLogger(): Logger | null {
  if (logger) return logger;
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
  if (!token || !host) {
    if (process.env.NODE_ENV !== "production" && !warned) {
      warned = true;
      console.warn(
        "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN / NEXT_PUBLIC_POSTHOG_HOST variable required by PostHog is missing or un-configured, this causes logs to be silently missed. This error stops appearing once they are configured",
      );
    }
    return null;
  }
  try {
    provider = new LoggerProvider({
      resource: resourceFromAttributes({ "service.name": "sarisari-website" }),
      processors: [
        new BatchLogRecordProcessor({
          exporter: new OTLPLogExporter({
            url: `${host.replace(/\/+$/, "")}/i/v1/logs`,
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            timeoutMillis: 3000,
          }),
        }),
      ],
    });
    logger = provider.getLogger("sarisari-website");
    return logger;
  } catch {
    // Logging must never break the app.
    return null;
  }
}

/** Emit one log line to PostHog Logs. Returns immediately; delivery is batched. */
export function logToPostHog(level: Level, body: string, attributes: AnyValueMap = {}): void {
  try {
    getLogger()?.emit({
      body,
      severityNumber: SEVERITY[level],
      severityText: level.toUpperCase(),
      attributes,
    });
  } catch {
    // Logging must never break the app.
  }
}

/**
 * Send any batched lines. Call from after() or at shutdown, never before the app
 * serves. Bounded and error-safe, so a slow PostHog host cannot hold up the work.
 */
export async function flushPostHogLogs(): Promise<void> {
  if (!provider) return;
  try {
    await Promise.race([provider.forceFlush(), new Promise<void>((resolve) => setTimeout(resolve, 3000))]);
  } catch {
    // Ignore delivery failures.
  }
}
