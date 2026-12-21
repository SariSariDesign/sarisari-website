import { isProductionHost, onOptOut } from "@/lib/tracking";

// The preview flag also allows localhost. All hosts still need consent.
export function shouldStartPostHog({ hostname, cookie, previewFlag, optedOut }: {
  hostname: string;
  cookie: string;
  previewFlag: string | undefined;
  optedOut: boolean;
}): boolean {
  return (
    (isProductionHost(hostname) || previewFlag === "1") &&
    !optedOut &&
    cookie.split(";").some((part) => part.trim() === "ss_geo_consent=granted")
  );
}

/** The one PostHog method consent needs, so tests can pass a stand-in. */
type PostHogClient = { opt_out_capturing: () => void };

/** Subscribe after init to honour later footer opt-outs. Returns the unsubscribe function. */
export function applyPostHogConsent(client: PostHogClient): () => void {
  return onOptOut(() => client.opt_out_capturing());
}
