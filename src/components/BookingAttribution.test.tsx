import { fireEvent, render } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { firstTouchContext, firstTouchUtm, resetAttributionForTests } from "@/lib/attribution";
import { resetRecordablePathsForTests } from "@/lib/recordable-paths";
import { PRIVACY_CHOICE_KEY, optOutOfTracking, resetConsentForTests } from "@/lib/tracking";
import { BookingAttribution } from "./BookingAttribution";

const CALL = "https://calendly.com/sarisari/30min";
const PATHS = ["/", "/start", "/work"]; // the layout's page allowlist
const visit = (path: string) => window.history.replaceState(null, "", path);
// jsdom can't follow links; cancelling the click keeps it from trying.
const stay = (e: Event) => e.preventDefault();

function page() {
  return render(
    <StrictMode>
      <a data-testid="book" href={CALL} target="_blank" rel="noopener noreferrer">
        <span data-testid="label">Book a call</span>
      </a>
      <a data-testid="tagged" href={`${CALL}?utm_source=email_signature`}>
        Book
      </a>
      <a data-testid="work" href="/work">
        Work
      </a>
      <BookingAttribution paths={PATHS} />
    </StrictMode>,
  );
}

const link = (view: ReturnType<typeof page>, id: string) => view.getByTestId(id) as HTMLAnchorElement;

beforeEach(() => {
  localStorage.clear();
  resetConsentForTests();
  resetAttributionForTests();
  resetRecordablePathsForTests();
  (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  visit("/");
  document.addEventListener("click", stay);
});
afterEach(() => document.removeEventListener("click", stay));

describe("BookingAttribution", () => {
  it("renders nothing and leaves links alone until they are used", () => {
    visit("/start?utm_source=google&utm_medium=cpc");
    const view = page();
    expect(link(view, "book").getAttribute("href")).toBe(CALL);
    expect(view.container.querySelectorAll("a")).toHaveLength(3);
  });

  it("tags a Calendly link when it is clicked, with the landing page's tags", () => {
    visit("/start?utm_source=google&utm_medium=cpc&gclid=abc");
    const view = page();
    visit("/work"); // in-site navigation dropped the query string
    fireEvent.click(view.getByTestId("label")); // the click lands on the label inside the link
    expect(link(view, "book").href).toBe(`${CALL}?utm_source=google&utm_medium=cpc`);
  });

  it.each(["auxclick", "contextmenu"])("tags the link on %s too (new-tab opens)", (type) => {
    visit("/start?utm_source=linkedin");
    const view = page();
    fireEvent(link(view, "book"), new MouseEvent(type, { bubbles: true, cancelable: true }));
    expect(link(view, "book").href).toBe(`${CALL}?utm_source=linkedin`);
  });

  it("tags once: a second click doesn't stack tags", () => {
    visit("/start?utm_source=google");
    const view = page();
    fireEvent.click(link(view, "book"));
    fireEvent.click(link(view, "book"));
    expect(link(view, "book").href).toBe(`${CALL}?utm_source=google`);
  });

  it("keeps a tag the link already carries", () => {
    visit("/start?utm_source=google&utm_medium=cpc");
    const view = page();
    fireEvent.click(link(view, "tagged"));
    expect(link(view, "tagged").href).toBe(`${CALL}?utm_source=email_signature&utm_medium=cpc`);
  });

  it("gives an untagged visitor exactly today's link", () => {
    const view = page();
    fireEvent.click(link(view, "book"));
    expect(link(view, "book").getAttribute("href")).toBe(CALL);
    expect(link(view, "book").hasAttribute("data-booking-href")).toBe(false);
  });

  it("never touches other links", () => {
    visit("/start?utm_source=google");
    const view = page();
    fireEvent.click(link(view, "work"));
    expect(link(view, "work").getAttribute("href")).toBe("/work");
    expect(link(view, "work").hasAttribute("data-booking-href")).toBe(false);
  });

  it("gives a visitor who opted out earlier exactly today's link", () => {
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    visit("/start?utm_source=google");
    const view = page();
    fireEvent.click(link(view, "book"));
    expect(link(view, "book").getAttribute("href")).toBe(CALL);
  });

  it("restores a tagged link the moment the visitor opts out, and stops tagging", () => {
    visit("/start?utm_source=google");
    const view = page();
    fireEvent.click(link(view, "book"));
    fireEvent.click(link(view, "tagged"));
    expect(link(view, "book").href).toContain("utm_source=google");

    optOutOfTracking();
    expect(link(view, "book").getAttribute("href")).toBe(CALL);
    expect(link(view, "book").hasAttribute("data-booking-href")).toBe(false);
    expect(link(view, "tagged").getAttribute("href")).toBe(`${CALL}?utm_source=email_signature`);

    fireEvent.click(link(view, "book"));
    expect(link(view, "book").getAttribute("href")).toBe(CALL);
  });

  it("forgets the visitor's tags when they opt out", () => {
    visit("/start?utm_source=google");
    page();
    optOutOfTracking();
    localStorage.clear();
    resetConsentForTests(); // look behind the opt-out: the tags are gone from memory
    visit("/work");
    expect(firstTouchUtm()).toEqual({});
  });

  it("remembers the landing page on mount, using the layout's allowlist, through in-site navigation", () => {
    visit("/start?utm_source=google&email=a%40b.com");
    page();
    visit("/work");
    expect(firstTouchContext()).toEqual({ landing: "/start" });
  });

  it("remembers no landing page for a page off the allowlist", () => {
    visit("/s/abc123");
    page();
    expect(firstTouchContext()).toEqual({});
  });

  it("forgets the landing page when the visitor opts out", () => {
    visit("/start");
    page();
    optOutOfTracking();
    expect(firstTouchContext()).toEqual({});
    localStorage.clear();
    resetConsentForTests(); // look behind the opt-out
    expect(firstTouchContext()).toEqual({});
  });

  it("follows the page when a tagged link is re-rendered to point at another booking", () => {
    visit("/start?utm_source=google");
    const view = page();
    fireEvent.click(link(view, "book"));
    link(view, "book").setAttribute("href", "https://calendly.com/sarisari/the-audit"); // what React does on re-render
    fireEvent.click(link(view, "book"));
    expect(link(view, "book").href).toBe("https://calendly.com/sarisari/the-audit?utm_source=google");
    optOutOfTracking();
    expect(link(view, "book").getAttribute("href")).toBe("https://calendly.com/sarisari/the-audit");
  });

  it("stops listening once unmounted", () => {
    visit("/start?utm_source=google");
    const view = page();
    const outside = document.body.appendChild(document.createElement("a"));
    outside.href = CALL;
    view.unmount();
    fireEvent.click(outside);
    expect(outside.getAttribute("href")).toBe(CALL);
    outside.remove();
  });
});
