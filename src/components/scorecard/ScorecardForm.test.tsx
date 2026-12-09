import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DIAGNOSTIC_BOOKING_URL } from "@/content/site";
import { ScorecardForm } from "./ScorecardForm";

async function fill() {
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Name"), "Ada Lovelace");
  await u.type(screen.getByLabelText("Company"), "Engines");
  await u.type(screen.getByLabelText("Work email"), "ada@example.com");
  await u.selectOptions(screen.getByLabelText("Funding stage"), "Seed");
  await u.type(screen.getByLabelText(/company website/i), "engines.io");
  await u.click(screen.getByRole("button", { name: /get your free activation scorecard/i }));
}

describe("ScorecardForm", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows validation errors instead of submitting an empty form", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<ScorecardForm />);
    await userEvent.click(screen.getByRole("button", { name: /get your free activation scorecard/i }));
    expect(screen.getByText("Please enter your name.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts to /api/scorecard-request and shows the confirmation", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true, duplicate: false }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ScorecardForm />);
    await fill();
    expect(await screen.findByRole("heading", { name: "Your scorecard is on its way." })).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/scorecard-request");
  });

  it("sends the confirmation's booking button to the on-site Diagnostic intake, in the same tab", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ok: true, duplicate: false })));
    const { container } = render(<ScorecardForm />);
    await fill();
    await screen.findByRole("heading", { name: "Your scorecard is on its way." });
    const book = container.querySelector('a[data-track="scorecard_confirmation_book_diagnostic"]');
    expect(book).not.toBeNull();
    expect(book).toHaveAttribute("href", "/intro?offer=the-diagnostic");
    expect(book).not.toHaveAttribute("target");
  });

  it("sends the duplicate confirmation's booking button to the same on-site page by default", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ok: true, duplicate: true })));
    const { container } = render(<ScorecardForm />);
    await fill();
    await screen.findByRole("heading", { name: "You've already got one on the way." });
    const book = container.querySelector('a[data-track="scorecard_confirmation_book_diagnostic"]');
    expect(book).toHaveAttribute("href", "/intro?offer=the-diagnostic");
    expect(book).not.toHaveAttribute("target");
  });

  it.each([
    ["done", { ok: true, duplicate: false }, "Your scorecard is on its way."],
    ["duplicate", { ok: true, duplicate: true }, "You've already got one on the way."],
  ])("bookingHref: the %s confirmation keeps an offsite Calendly link, in a new tab", async (_name, reply, heading) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(reply)));
    const { container } = render(
      <ScorecardForm source="squeeze-start" compact bookingHref={DIAGNOSTIC_BOOKING_URL} />,
    );
    await fill();
    await screen.findByRole("heading", { name: heading });
    const book = container.querySelector('a[data-track="scorecard_confirmation_book_diagnostic"]');
    expect(book).toHaveAttribute("href", DIAGNOSTIC_BOOKING_URL);
    expect(book).toHaveAttribute("target", "_blank");
    expect(book).toHaveAttribute("rel", "noopener noreferrer");
    expect(container.querySelector('a[href^="/intro"]')).toBeNull();
  });

  it("shows the duplicate state when the API reports one", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ok: true, duplicate: true })));
    render(<ScorecardForm />);
    await fill();
    expect(await screen.findByRole("heading", { name: "You've already got one on the way." })).toBeInTheDocument();
  });

  it("shows the error state on a failed request and lets the user try again", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 500 })));
    render(<ScorecardForm />);
    await fill();
    expect(await screen.findByRole("heading", { name: "Something went wrong." })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("button", { name: /get your free activation scorecard/i })).toBeInTheDocument();
  });
});
