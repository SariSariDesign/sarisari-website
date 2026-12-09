import { fireEvent, render } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { JOURNEY_KEY, readJourney, resetJourneyForTests } from "@/lib/journey";
import { RECORDABLE_PATHS } from "@/lib/journey-paths";
import { optOutOfTracking, resetConsentForTests } from "@/lib/tracking";
import { JourneyRecorder } from "./JourneyRecorder";

// The router isn't running in a unit test; the test decides the current pathname.
const route = vi.hoisted(() => ({ pathname: "/" as string | null }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));

const steps = () => readJourney().map((e) => (e.t === "page" ? e.p : e.l));

function page() {
  return (
    <StrictMode>
      <a data-track="nav_book_call" href="#x">
        <span>
          Book a call <svg data-testid="icon" aria-hidden />
        </span>
      </a>
      <button type="button" data-track="footer_privacy_choices">
        Your privacy choices
      </button>
      <button type="button" data-track="Bad Label">
        Bad
      </button>
      <input data-testid="email" defaultValue="a@b.com" />
      <p data-testid="plain">Plain text</p>
      <JourneyRecorder paths={RECORDABLE_PATHS} />
    </StrictMode>
  );
}

/** A client-side route change: same component instance, new pathname. */
function navigate(view: ReturnType<typeof render>, pathname: string) {
  route.pathname = pathname;
  view.rerender(page());
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetConsentForTests();
  resetJourneyForTests();
  (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  route.pathname = "/";
});

describe("JourneyRecorder", () => {
  it("renders nothing", () => {
    const { container } = render(<JourneyRecorder paths={RECORDABLE_PATHS} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("records the first page once, even under Strict Mode's double effects", () => {
    render(page());
    expect(steps()).toEqual(["/"]);
  });

  it("records each route transition in order", () => {
    const view = render(page());
    navigate(view, "/work");
    navigate(view, "/work/kenchan-ramen");
    navigate(view, "/");
    expect(steps()).toEqual(["/", "/work", "/work/kenchan-ramen", "/"]);
  });

  it("does not record the same page again on a re-render", () => {
    const view = render(page());
    view.rerender(page());
    expect(steps()).toEqual(["/"]);
  });

  it("skips report pages and unknown paths, and carries on after them", () => {
    route.pathname = "/s/abc123";
    const view = render(page());
    navigate(view, "/contact");
    route.pathname = null; // no pathname (e.g. outside the App Router)
    view.rerender(page());
    expect(steps()).toEqual(["/contact"]);
    expect(sessionStorage.getItem(JOURNEY_KEY)).not.toContain("abc123");
  });

  it("records a click by the label of the tracked ancestor, not the icon clicked", () => {
    const view = render(page());
    fireEvent.click(view.getByTestId("icon"));
    expect(steps()).toEqual(["/", "nav_book_call"]);
  });

  it("records only the label: no text, href or input value", () => {
    const view = render(page());
    fireEvent.click(view.getByTestId("icon"));
    fireEvent.click(view.getByTestId("email"));
    fireEvent.click(view.getByTestId("plain"));
    fireEvent.click(view.getByRole("button", { name: "Bad" }));
    const raw = sessionStorage.getItem(JOURNEY_KEY)!;
    expect(Object.keys(JSON.parse(raw).events[1]).sort()).toEqual(["at", "l", "t"]);
    expect(steps()).toEqual(["/", "nav_book_call"]);
    for (const leak of ["a@b.com", "Book a call", "Plain text", "#x", "Bad"]) expect(raw).not.toContain(leak);
  });

  it("never records the privacy-choices click", () => {
    const view = render(page());
    fireEvent.click(view.getByRole("button", { name: "Your privacy choices" }));
    expect(steps()).toEqual(["/"]);
  });

  it("opt-out mid-session clears the journey and stops recording pages and clicks", () => {
    const view = render(page());
    fireEvent.click(view.getByTestId("icon"));
    optOutOfTracking();
    expect(sessionStorage.getItem(JOURNEY_KEY)).toBeNull();
    navigate(view, "/work");
    fireEvent.click(view.getByTestId("icon"));
    expect(sessionStorage.getItem(JOURNEY_KEY)).toBeNull();
    expect(steps()).toEqual([]);
  });

  it("records only the pages the layout allows", () => {
    route.pathname = "/work";
    render(<JourneyRecorder paths={["/"]} />);
    expect(steps()).toEqual([]);
  });

  it("re-reads the stored journey when the page comes back from the back/forward cache", () => {
    const view = render(page());
    const newer = [
      { t: "page", p: "/", at: 1 },
      { t: "page", p: "/start", at: 2 },
    ];
    sessionStorage.setItem(JOURNEY_KEY, JSON.stringify({ v: 1, events: newer })); // recorded by a later document
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    fireEvent.click(view.getByTestId("icon"));
    expect(steps()).toEqual(["/", "/start", "nav_book_call"]);
  });

  it("stops listening for clicks once unmounted", () => {
    const view = render(page());
    const outside = document.body.appendChild(document.createElement("button"));
    outside.dataset.track = "outside_button";
    view.unmount();
    fireEvent.click(outside);
    outside.remove();
    expect(steps()).toEqual(["/"]);
  });
});
