import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRIVACY_CHOICE_KEY, hasOptedOut, onOptOut, optOutOfTracking, resetConsentForTests } from "./tracking";

const consentUpdates = () =>
  ((window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? [])
    .map((e) => Array.from(e))
    .filter((e) => e[0] === "consent" && e[1] === "update");

beforeEach(() => {
  localStorage.clear();
  resetConsentForTests();
  (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
});
afterEach(() => vi.restoreAllMocks());

/** Private mode / blocked site data: every localStorage call throws. */
function blockStorage() {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("blocked", "SecurityError");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("blocked", "SecurityError");
  });
}

describe("hasOptedOut", () => {
  it("is false until the visitor opts out", () => {
    expect(hasOptedOut()).toBe(false);
  });

  it("is true when an earlier visit stored the choice", () => {
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    expect(hasOptedOut()).toBe(true);
  });

  it("is false, not an error, when storage is blocked", () => {
    blockStorage();
    expect(hasOptedOut()).toBe(false);
  });
});

describe("optOutOfTracking", () => {
  it("flips hasOptedOut for this page even when the choice can't be stored", () => {
    blockStorage();
    expect(() => optOutOfTracking()).not.toThrow();
    expect(hasOptedOut()).toBe(true);
    expect(consentUpdates()).toHaveLength(1);
  });

  it("tells subscribers once, mid-session", () => {
    const listener = vi.fn();
    onOptOut(listener);
    expect(listener).not.toHaveBeenCalled();
    optOutOfTracking();
    expect(listener).toHaveBeenCalledTimes(1);
    optOutOfTracking(); // a second click on the footer button
    expect(listener).toHaveBeenCalledTimes(1);
    expect(consentUpdates()).toHaveLength(2); // consent is still re-sent, as before
  });

  it("tells subscribers when the choice was already stored by another tab", () => {
    const listener = vi.fn();
    onOptOut(listener);
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied"); // the visitor opted out in a second tab
    optOutOfTracking();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not tell a subscriber twice when it was told at subscribe time", () => {
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    const listener = vi.fn();
    onOptOut(listener);
    optOutOfTracking();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("tells subscribers even when storage is blocked", () => {
    blockStorage();
    const listener = vi.fn();
    onOptOut(listener);
    optOutOfTracking();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("still tells the other subscribers when one throws", () => {
    const later = vi.fn();
    onOptOut(() => {
      throw new Error("boom");
    });
    onOptOut(later);
    expect(() => optOutOfTracking()).not.toThrow();
    expect(later).toHaveBeenCalledTimes(1);
  });
});

describe("onOptOut", () => {
  it("calls a late subscriber straight away when the visitor already opted out", () => {
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    const listener = vi.fn();
    onOptOut(listener);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("stops telling a subscriber that unsubscribed", () => {
    const listener = vi.fn();
    const unsubscribe = onOptOut(listener);
    unsubscribe();
    optOutOfTracking();
    expect(listener).not.toHaveBeenCalled();
  });
});
