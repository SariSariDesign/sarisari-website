import { act, render } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { intro } from "@/content/site";
import { captureFirstTouch, resetAttributionForTests } from "@/lib/attribution";
import type { OfferSlug } from "@/lib/booking";
import { setRecordablePaths } from "@/lib/recordable-paths";
import { optOutOfTracking, resetConsentForTests } from "@/lib/tracking";
import { CalendlyInline } from "./CalendlyInline";

const WIDGET_SRC = "https://assets.calendly.com/assets/external/widget.js";
const CALL = "https://calendly.com/sarisari/30min";
const AUDIT = "https://calendly.com/sarisari/the-audit";
const EMBED = "hide_gdpr_banner=1&hide_event_type_details=1";

type InitOptions = { url: string; parentElement: HTMLElement } & Record<string, unknown>;

/**
 * Query keys the real widget.js copies from the embedding page's address into the calendar's
 * URL (its getUtmParamsFromHost): the five UTM tags and salesforce_uuid. Observed by Dwight
 * against widget.js sha256 718ec5e8…a83e; not in this repo, so modelled here.
 */
const HOST_COPIED_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "salesforce_uuid"];

/**
 * Stands in for Calendly's widget.js, faithful to the two behaviours that matter for privacy:
 * 1. While the document is still loading, the call is queued until DOMContentLoaded and runs
 *    then, with whatever the address is by that time. A queued call cannot be cancelled.
 * 2. When it runs, it fills every key in HOST_COPIED_KEYS that the explicit URL lacks from the
 *    page's current address (the explicit URL wins on a key it has). It puts an iframe in the parent.
 * `frame.dataset.url` is the URL the calendar really loads.
 */
const initInlineWidget = vi.fn((options: InitOptions) => {
  const run = () => {
    const url = new URL(options.url);
    const host = new URLSearchParams(window.location.search);
    for (const key of HOST_COPIED_KEYS) {
      if (!url.searchParams.has(key) && host.has(key)) url.searchParams.set(key, host.get(key)!);
    }
    const frame = document.createElement("iframe");
    frame.title = "Stub Calendly";
    frame.dataset.url = url.toString();
    options.parentElement.appendChild(frame);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true });
  else run();
});

/** Make the document report `loading` until `finishLoading()` is called. */
function documentLoading() {
  Object.defineProperty(document, "readyState", { configurable: true, get: () => "loading" });
  return () => {
    delete (document as unknown as { readyState?: string }).readyState;
    document.dispatchEvent(new Event("DOMContentLoaded"));
  };
}
const loadedUrls = (container: HTMLElement) => frames(container).map((f) => f.dataset.url);
const calendlyLoaded = () => {
  window.Calendly = { initInlineWidget };
};

const scripts = () => [...document.head.querySelectorAll<HTMLScriptElement>(`script[src="${WIDGET_SRC}"]`)];
const widget = (container: HTMLElement) => container.querySelector<HTMLElement>(".calendly-inline-widget")!;
const frames = (container: HTMLElement) => [...widget(container).querySelectorAll("iframe")];
const fallback = (container: HTMLElement) => container.querySelector<HTMLAnchorElement>("a[data-track^='intro_fallback']")!;

function mount(offer: OfferSlug = "call") {
  const navigate = vi.fn<(path: string) => void>();
  const view = render(<CalendlyInline offer={offer} navigate={navigate} />);
  return { ...view, navigate };
}

beforeEach(() => {
  localStorage.clear();
  resetConsentForTests();
  resetAttributionForTests();
  setRecordablePaths(["/", "/intro"]);
  (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  window.history.replaceState(null, "", "/intro");
  initInlineWidget.mockClear();
  delete window.Calendly;
});
afterEach(() => {
  delete (document as unknown as { readyState?: string }).readyState;
  for (const script of scripts()) script.remove();
  delete window.Calendly;
  vi.restoreAllMocks();
});

describe("CalendlyInline: loading the calendar", () => {
  it("adds Calendly's script once and starts the widget when it has loaded", () => {
    const { container } = mount();
    expect(scripts()).toHaveLength(1);
    expect(scripts()[0].async).toBe(true);
    expect(initInlineWidget).not.toHaveBeenCalled();
    expect(widget(container)).toHaveAttribute("aria-busy", "true");
    expect(widget(container)).toHaveAttribute("data-auto-load", "false");
    expect(container.querySelector('[role="status"]')).toHaveTextContent(intro.loading);

    calendlyLoaded();
    act(() => void scripts()[0].dispatchEvent(new Event("load")));

    expect(initInlineWidget).toHaveBeenCalledTimes(1);
    expect(initInlineWidget.mock.calls[0][0].url).toBe(`${CALL}?${EMBED}`);
    expect(initInlineWidget.mock.calls[0][0].parentElement).toBe(widget(container));
    expect(widget(container)).toHaveAttribute("aria-busy", "false");
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(frames(container)).toHaveLength(1);
  });

  it("reuses a script that is already on the page instead of adding a second", () => {
    const first = mount();
    const second = mount();
    expect(scripts()).toHaveLength(1);

    calendlyLoaded();
    act(() => void scripts()[0].dispatchEvent(new Event("load")));
    expect(initInlineWidget).toHaveBeenCalledTimes(2);
    expect(frames(first.container)).toHaveLength(1);
    expect(frames(second.container)).toHaveLength(1);
  });

  it("starts straight away, with no script, when Calendly is already loaded", () => {
    calendlyLoaded();
    const { container } = mount();
    expect(scripts()).toHaveLength(0);
    expect(initInlineWidget).toHaveBeenCalledTimes(1);
    expect(frames(container)).toHaveLength(1);
  });

  it("leaves exactly one calendar when React mounts it twice (Strict Mode)", () => {
    calendlyLoaded();
    const { container } = render(
      <StrictMode>
        <CalendlyInline offer="call" navigate={vi.fn()} />
      </StrictMode>,
    );
    expect(frames(container)).toHaveLength(1);
  });

  it.each([
    ["call", CALL],
    ["the-audit", AUDIT],
  ] as const)("books the %s calendar", (offer, url) => {
    calendlyLoaded();
    mount(offer);
    expect(initInlineWidget.mock.calls[0][0].url).toBe(`${url}?${EMBED}`);
  });

  it("passes Calendly the URL, the parent and the resize flag only: no prefill, no visitor data", () => {
    calendlyLoaded();
    mount();
    expect(Object.keys(initInlineWidget.mock.calls[0][0]).sort()).toEqual(["parentElement", "resize", "url"]);
    // The embed sizes itself to its content, so it can grow on a phone.
    expect(initInlineWidget.mock.calls[0][0].resize).toBe(true);
  });

  it("says so, keeps the fallback link and does not throw when the script fails to load", () => {
    const { container } = mount();
    const script = scripts()[0];
    expect(() => act(() => void script.dispatchEvent(new Event("error")))).not.toThrow();
    expect(container.querySelector('[role="status"]')).toHaveTextContent(intro.failed);
    expect(widget(container)).toHaveAttribute("aria-busy", "false");
    expect(fallback(container)).toHaveAttribute("href", CALL);
    expect(initInlineWidget).not.toHaveBeenCalled();
    // A failed script is taken away, so a later visit to the page tries again.
    expect(scripts()).toHaveLength(0);
  });
});

describe("CalendlyInline: coming back to the page", () => {
  it("tries again with a fresh script when the first one failed after the visitor had left", () => {
    const first = mount();
    const dead = scripts()[0];
    first.unmount(); // navigated away while the script was still loading
    dead.dispatchEvent(new Event("error")); // nobody is listening for this visit any more
    expect(scripts()).toHaveLength(0);

    const { container } = mount();
    expect(scripts()).toHaveLength(1);
    expect(scripts()[0]).not.toBe(dead);
    calendlyLoaded();
    act(() => void scripts()[0].dispatchEvent(new Event("load")));
    expect(initInlineWidget).toHaveBeenCalledTimes(1);
    expect(frames(container)).toHaveLength(1);
  });

  it("starts the calendar when the script finished loading while the visitor was away", () => {
    const first = mount();
    first.unmount();
    calendlyLoaded();
    scripts()[0].dispatchEvent(new Event("load"));
    expect(initInlineWidget).not.toHaveBeenCalled();

    const { container } = mount();
    expect(scripts()).toHaveLength(1);
    expect(initInlineWidget).toHaveBeenCalledTimes(1);
    expect(frames(container)).toHaveLength(1);
  });

  it("does not wait forever on a script that loaded without Calendly in it", () => {
    const first = mount();
    act(() => void scripts()[0].dispatchEvent(new Event("load"))); // loaded, but defined nothing
    expect(first.container.querySelector('[role="status"]')).toHaveTextContent(intro.failed);
    first.unmount();

    const { container } = mount();
    expect(container.querySelector('[role="status"]')).toHaveTextContent(intro.failed);
    expect(widget(container)).toHaveAttribute("aria-busy", "false");
  });

  it("starts the calendar while React mounts it twice and the script is still loading (Strict Mode)", () => {
    const { container } = render(
      <StrictMode>
        <CalendlyInline offer="call" navigate={vi.fn()} />
      </StrictMode>,
    );
    expect(scripts()).toHaveLength(1);
    calendlyLoaded();
    act(() => void scripts()[0].dispatchEvent(new Event("load")));
    expect(initInlineWidget).toHaveBeenCalledTimes(1);
    expect(frames(container)).toHaveLength(1);
  });
});

describe("CalendlyInline: campaign tags in the address bar", () => {
  // Calendly's own script is understood to copy utm_* from the embedding page's address into
  // the calendar. For a visitor who opted out, there must be none there for it to copy.
  const LANDING = "/intro?offer=the-audit&utm_source=newsletter&utm_medium=email&utm_campaign=c&utm_content=d&utm_term=e&gclid=G#top";

  it("leaves the address alone for a visitor who has not opted out", () => {
    window.history.replaceState({ kept: true }, "", LANDING);
    calendlyLoaded();
    mount("the-audit");
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(LANDING);
  });

  it("takes the five UTM tags out of the address before starting an opted-out visitor's calendar", () => {
    window.history.replaceState({ kept: true }, "", LANDING);
    optOutOfTracking();
    let addressAtStart = "";
    initInlineWidget.mockImplementationOnce(() => void (addressAtStart = window.location.search));
    calendlyLoaded();
    mount("the-audit");
    expect(addressAtStart).toBe("?offer=the-audit&gclid=G");
    expect(window.location.pathname + window.location.search + window.location.hash).toBe("/intro?offer=the-audit&gclid=G#top");
    expect(window.history.state).toEqual({ kept: true }); // the router's history entry is kept
    expect(initInlineWidget.mock.calls[0][0].url).toBe(`${AUDIT}?${EMBED}`);
  });

  it("takes them out, and restarts the calendar, when the visitor opts out afterwards", () => {
    window.history.replaceState(null, "", "/intro?utm_source=newsletter");
    calendlyLoaded();
    mount();
    expect(initInlineWidget.mock.calls[0][0].url).toBe(`${CALL}?${EMBED}&utm_source=newsletter`);
    act(() => optOutOfTracking());
    expect(window.location.search).toBe("");
    expect(initInlineWidget).toHaveBeenCalledTimes(2);
    expect(initInlineWidget.mock.calls[1][0].url).toBe(`${CALL}?${EMBED}`);
  });
});

describe("CalendlyInline: what the vendor can inherit from the page's address", () => {
  const PRIVATE = "salesforce_uuid=PRIVATE-CRM-ID";
  const hostAddress = () => window.location.pathname + window.location.search + window.location.hash;

  it("does not let a denied visitor's host identifier or tags reach the calendar", () => {
    window.history.replaceState({ kept: true }, "", `/intro?${PRIVATE}&utm_source=x&ref=r#top`);
    optOutOfTracking();
    calendlyLoaded();
    const { container } = mount();
    expect(loadedUrls(container)).toEqual([`${CALL}?${EMBED}`]);
    expect(hostAddress()).toBe("/intro?ref=r#top"); // unrelated params and hash kept
    expect(window.history.state).toEqual({ kept: true });
  });

  it("does not let an allowed visitor's host identifier reach the calendar either", () => {
    window.history.replaceState({ kept: true }, "", `/intro?${PRIVATE}&ref=r#top`);
    calendlyLoaded();
    const { container } = mount();
    expect(loadedUrls(container)).toEqual([`${CALL}?${EMBED}`]);
    expect(loadedUrls(container)[0]).not.toContain("PRIVATE");
    // The address is put back for an allowed visitor (a reload keeps its tags).
    expect(hostAddress()).toBe(`/intro?${PRIVATE}&ref=r#top`);
    expect(window.history.state).toEqual({ kept: true });
  });

  it("sends exactly the first-touch tags, with no later fill-ins from the current address", () => {
    captureFirstTouch({ search: "?utm_source=first" });
    window.history.replaceState(null, "", "/intro?utm_source=second&utm_campaign=later&utm_term=t");
    calendlyLoaded();
    const { container } = mount();
    expect(loadedUrls(container)).toEqual([`${CALL}?${EMBED}&utm_source=first`]);
  });

  it("starts nothing, and says so, when the address cannot be cleaned and holds a host identifier", () => {
    window.history.replaceState(null, "", `/intro?${PRIVATE}`);
    vi.spyOn(window.history, "replaceState").mockImplementation(() => {
      throw new Error("history unavailable");
    });
    calendlyLoaded();
    const { container } = mount();
    expect(frames(container)).toHaveLength(0);
    expect(container.querySelector('[role="status"]')).toHaveTextContent(intro.failed);
    expect(fallback(container)).toHaveAttribute("href", CALL);
  });

  it("starts normally when history is unavailable but the address holds nothing to inherit", () => {
    window.history.replaceState(null, "", "/intro?ref=r");
    vi.spyOn(window.history, "replaceState").mockImplementation(() => {
      throw new Error("history unavailable");
    });
    calendlyLoaded();
    const { container } = mount();
    expect(loadedUrls(container)).toEqual([`${CALL}?${EMBED}`]);
  });

  it("cleans the address again when a visitor opts out while the calendar is showing", () => {
    window.history.replaceState(null, "", `/intro?${PRIVATE}&utm_source=x`);
    calendlyLoaded();
    const { container } = mount();
    expect(loadedUrls(container)).toEqual([`${CALL}?${EMBED}&utm_source=x`]);
    act(() => optOutOfTracking());
    expect(loadedUrls(container)).toEqual([`${CALL}?${EMBED}`]);
    expect(hostAddress()).toBe("/intro");
  });
});

describe("CalendlyInline: the vendor's deferred start while the document is loading", () => {
  const TAGGED = "?utm_source=linkedin&utm_medium=social";

  it("asks the vendor nothing until the document is ready, then starts one calendar", () => {
    captureFirstTouch({ search: TAGGED });
    const finishLoading = documentLoading();
    calendlyLoaded();
    const { container } = mount();
    expect(initInlineWidget).not.toHaveBeenCalled();
    act(() => finishLoading());
    expect(initInlineWidget).toHaveBeenCalledTimes(1);
    expect(loadedUrls(container)).toEqual([`${CALL}?${EMBED}&utm_source=linkedin&utm_medium=social`]);
  });

  it("opting out while the document is loading leaves one plain calendar, never a tagged one", () => {
    captureFirstTouch({ search: TAGGED });
    window.history.replaceState(null, "", "/intro?utm_source=linkedin");
    const finishLoading = documentLoading();
    calendlyLoaded();
    const { container } = mount();
    act(() => optOutOfTracking());
    act(() => finishLoading());
    expect(loadedUrls(container)).toEqual([`${CALL}?${EMBED}`]);
  });

  it("starts nothing if it is removed before the document is ready", () => {
    const finishLoading = documentLoading();
    calendlyLoaded();
    const { unmount } = mount();
    unmount();
    act(() => finishLoading());
    expect(initInlineWidget).not.toHaveBeenCalled();
  });

  it("starts nothing for an offer it was changed away from before the document is ready", () => {
    const finishLoading = documentLoading();
    calendlyLoaded();
    const { container, rerender, navigate } = mount("call");
    rerender(<CalendlyInline offer="the-audit" navigate={navigate} />);
    act(() => finishLoading());
    expect(loadedUrls(container)).toEqual([`${AUDIT}?${EMBED}`]);
  });

  it("leaves one calendar under Strict Mode when the document finishes loading afterwards", () => {
    const finishLoading = documentLoading();
    calendlyLoaded();
    const { container } = render(
      <StrictMode>
        <CalendlyInline offer="call" navigate={vi.fn()} />
      </StrictMode>,
    );
    act(() => finishLoading());
    expect(initInlineWidget).toHaveBeenCalledTimes(1);
    expect(frames(container)).toHaveLength(1);
  });

  it("waits for the document after the script loads too", () => {
    const finishLoading = documentLoading();
    const { container } = mount();
    calendlyLoaded();
    act(() => void scripts()[0].dispatchEvent(new Event("load")));
    expect(initInlineWidget).not.toHaveBeenCalled();
    act(() => finishLoading());
    expect(loadedUrls(container)).toEqual([`${CALL}?${EMBED}`]);
  });
});

describe("CalendlyInline: fallback link", () => {
  it.each([
    ["call", CALL, "intro_fallback_book_call"],
    ["the-audit", AUDIT, "intro_fallback_book_audit"],
  ] as const)("%s: opens the plain Calendly page in a new tab", (offer, url, label) => {
    const { container } = mount(offer);
    const link = fallback(container);
    expect(link).toHaveTextContent(intro.fallback);
    expect(link.getAttribute("href")).toBe(url);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAttribute("data-track", label);
  });
});

describe("CalendlyInline: campaign tags", () => {
  const TAGGED = "?utm_source=linkedin&utm_medium=social&gclid=X";

  it("adds the visitor's first-touch UTM tags, and never the click ID", () => {
    captureFirstTouch({ search: TAGGED });
    calendlyLoaded();
    mount();
    const { url } = initInlineWidget.mock.calls[0][0];
    expect(url).toBe(`${CALL}?${EMBED}&utm_source=linkedin&utm_medium=social`);
    expect(url).not.toContain("gclid");
    expect(url).not.toContain("X");
  });

  it("uses the plain URL for a visitor who opted out before the page loaded", () => {
    captureFirstTouch({ search: TAGGED });
    optOutOfTracking();
    calendlyLoaded();
    mount();
    expect(initInlineWidget).toHaveBeenCalledTimes(1);
    expect(initInlineWidget.mock.calls[0][0].url).toBe(`${CALL}?${EMBED}`);
  });

  it("starts the calendar again with the plain URL when the visitor opts out afterwards", () => {
    captureFirstTouch({ search: TAGGED });
    calendlyLoaded();
    const { container } = mount();
    expect(initInlineWidget.mock.calls[0][0].url).toContain("utm_source=linkedin");

    act(() => optOutOfTracking());

    expect(initInlineWidget).toHaveBeenCalledTimes(2);
    expect(initInlineWidget.mock.calls[1][0].url).toBe(`${CALL}?${EMBED}`);
    expect(frames(container)).toHaveLength(1);
    expect(frames(container)[0].dataset.url).toBe(`${CALL}?${EMBED}`);
  });

  it("leaves an untagged visitor's calendar alone when they opt out", () => {
    calendlyLoaded();
    mount();
    act(() => optOutOfTracking());
    expect(initInlineWidget).toHaveBeenCalledTimes(1);
  });

  it("stops listening for the opt-out when it is removed from the page", () => {
    captureFirstTouch({ search: TAGGED });
    calendlyLoaded();
    const { unmount } = mount();
    unmount();
    act(() => optOutOfTracking());
    expect(initInlineWidget).toHaveBeenCalledTimes(1);
  });
});

describe("CalendlyInline: the booking message", () => {
  const SCHEDULED = { event: "calendly.event_scheduled", payload: { event: { uri: "https://evil.example/x" } } };

  function booked(offer: OfferSlug = "the-audit") {
    calendlyLoaded();
    const view = mount(offer);
    const frame = frames(view.container)[0];
    const send = (init: MessageEventInit) => act(() => void window.dispatchEvent(new MessageEvent("message", init)));
    return { ...view, frame, send };
  }

  it("sends the visitor to the offer's thank-you page, once, and never to a URL from the message", () => {
    const { frame, send, navigate } = booked();
    send({ origin: "https://calendly.com", source: frame.contentWindow, data: SCHEDULED });
    send({ origin: "https://calendly.com", source: frame.contentWindow, data: SCHEDULED });
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/thank-you/the-audit");
    expect(JSON.stringify(navigate.mock.calls)).not.toContain("evil.example");
  });

  it("goes to /thank-you/call for the intro call", () => {
    const { frame, send, navigate } = booked("call");
    send({ origin: "https://calendly.com", source: frame.contentWindow, data: { event: "calendly.event_scheduled" } });
    expect(navigate.mock.calls).toEqual([["/thank-you/call"]]);
  });

  it.each([
    "https://calendly.com.evil.com",
    "https://assets.calendly.com",
    "http://calendly.com",
    "https://www.calendly.com",
    "http://localhost:3000",
    "",
  ])("ignores a message from the origin %j", (origin) => {
    const { frame, send, navigate } = booked();
    send({ origin, source: frame.contentWindow, data: SCHEDULED });
    expect(navigate).not.toHaveBeenCalled();
  });

  it("ignores the page's own origin", () => {
    const { frame, send, navigate } = booked();
    send({ origin: window.location.origin, source: frame.contentWindow, data: SCHEDULED });
    expect(navigate).not.toHaveBeenCalled();
  });

  it("ignores Calendly's origin when the message did not come from the calendar's own frame", () => {
    const { send, navigate } = booked();
    const other = document.body.appendChild(document.createElement("iframe"));
    send({ origin: "https://calendly.com", source: other.contentWindow, data: SCHEDULED });
    send({ origin: "https://calendly.com", source: window, data: SCHEDULED });
    send({ origin: "https://calendly.com", data: SCHEDULED }); // no source at all
    expect(navigate).not.toHaveBeenCalled();
    other.remove();
  });

  it.each<[string, unknown]>([
    ["another Calendly event", { event: "calendly.date_and_time_selected" }],
    ["a near-miss event name", { event: "calendly.event_scheduled " }],
    ["a string", "calendly.event_scheduled"],
    ["a JSON string", JSON.stringify({ event: "calendly.event_scheduled" })],
    ["an array", ["calendly.event_scheduled"]],
    ["an array with an event property", Object.assign([], { event: "calendly.event_scheduled" })],
    ["null", null],
    ["undefined", undefined],
    ["an event that is not a string", { event: { toString: () => "calendly.event_scheduled" } }],
  ])("ignores %s from the calendar's frame", (_name, data) => {
    const { frame, send, navigate } = booked();
    send({ origin: "https://calendly.com", source: frame.contentWindow, data });
    expect(navigate).not.toHaveBeenCalled();
  });

  it("ignores everything before the calendar has started", () => {
    const { container, navigate } = mount("the-audit"); // Calendly's script has not loaded: no frame
    expect(frames(container)).toHaveLength(0);
    act(() => void window.dispatchEvent(new MessageEvent("message", { origin: "https://calendly.com", data: SCHEDULED })));
    expect(navigate).not.toHaveBeenCalled();
  });

  it("removes its message listener when it is removed from the page", () => {
    const added = vi.spyOn(window, "addEventListener");
    const removed = vi.spyOn(window, "removeEventListener");
    calendlyLoaded();
    const { unmount } = mount();
    const listeners = added.mock.calls.filter(([type]) => type === "message").map(([, listener]) => listener);
    expect(listeners).toHaveLength(1);
    unmount();
    expect(removed.mock.calls.filter(([type]) => type === "message").map(([, listener]) => listener)).toEqual(listeners);
  });
});
