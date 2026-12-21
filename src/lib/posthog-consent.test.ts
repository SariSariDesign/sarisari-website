import { beforeEach, describe, expect, it, vi } from "vitest";
import posthog from "posthog-js";
import { PRIVACY_CHOICE_KEY, optOutOfTracking, resetConsentForTests } from "@/lib/tracking";
import { applyPostHogConsent, shouldStartPostHog } from "./posthog-consent";

// The real client would start capturing and write its own storage; only the consent call matters here.
vi.mock("posthog-js", () => ({ default: { opt_out_capturing: vi.fn() } }));

const optOut = vi.mocked(posthog.opt_out_capturing);

beforeEach(() => {
  localStorage.clear();
  resetConsentForTests();
  optOut.mockClear();
  (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
});

describe("applyPostHogConsent", () => {
  it("leaves PostHog capturing for a visitor who hasn't opted out", () => {
    applyPostHogConsent(posthog);
    expect(optOut).not.toHaveBeenCalled();
  });

  it("turns PostHog off at init when the visitor opted out on an earlier visit", () => {
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    applyPostHogConsent(posthog);
    expect(optOut).toHaveBeenCalledTimes(1);
  });

  it("turns PostHog off when the visitor opts out later on the page", () => {
    applyPostHogConsent(posthog);
    optOutOfTracking();
    expect(optOut).toHaveBeenCalledTimes(1);
  });

  it("turns PostHog off even when the choice can't be stored", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    applyPostHogConsent(posthog);
    optOutOfTracking();
    setItem.mockRestore();
    expect(optOut).toHaveBeenCalledTimes(1);
  });
});

describe("shouldStartPostHog", () => {
  const granted = "other=1; ss_geo_consent=granted; last=2";
  const denied = "ss_geo_consent=denied";
  const prod = "www.sarisari.design";
  const preview = "branch.vercel.app";

  it.each([
    [prod, granted, undefined, false, true],
    [prod, denied, undefined, false, false],
    [prod, "", undefined, false, false],
    [prod, "ss_geo_consent=granted_extra", undefined, false, false],
    [prod, "other_ss_geo_consent=granted", undefined, false, false],
    [prod, granted, undefined, true, false],
    [preview, granted, undefined, false, false],
    [preview, granted, "true", false, false],
    [preview, granted, "1", false, true],
    [preview, denied, "1", false, false],
    [preview, granted, "1", true, false],
    ["localhost", granted, "1", false, true],
  ] as const)("host %s, cookie %s, flag %s, opted out %s → %s",
    (hostname, cookie, previewFlag, optedOut, expected) => {
      expect(shouldStartPostHog({ hostname, cookie, previewFlag, optedOut })).toBe(expected);
    });
});
