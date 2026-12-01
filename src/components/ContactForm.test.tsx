import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContactForm } from "./ContactForm";

afterEach(() => vi.unstubAllGlobals());
beforeEach(() => {
  (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
});

const leads = () =>
  ((window as unknown as { dataLayer: Record<string, unknown>[] }).dataLayer ?? []).filter(
    (e) => e.event === "generate_lead",
  );

async function fill() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/name/i), "Ada Lovelace");
  await user.type(screen.getByLabelText(/email/i), "ada@example.com");
  await user.type(screen.getByLabelText(/message/i), "Hello");
  await user.click(screen.getByRole("button", { name: /send/i }));
}

describe("ContactForm", () => {
  it("posts the fields and shows the success message", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ContactForm />);
    await fill();
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(/thanks/i);
    expect(status).toHaveFocus(); // so screen readers announce it after the form unmounts
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/contact");
    expect(JSON.parse(init.body)).toMatchObject({ name: "Ada Lovelace", email: "ada@example.com", message: "Hello" });
  });

  it("shows the server error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "Enter a valid email." }, { status: 400 })));
    render(<ContactForm />);
    await fill();
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid email.");
  });

  it("pushes generate_lead once, only after the server confirms, with no personal data", async () => {
    let resolve!: (r: Response) => void;
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise<Response>((r) => (resolve = r))));
    render(<ContactForm />);
    await fill();
    expect(leads()).toHaveLength(0); // clicked submit, server hasn't answered
    resolve(Response.json({ ok: true }));
    await screen.findByRole("status");
    expect(leads()).toEqual([{ event: "generate_lead", form_id: "contact_say_hello" }]);
    const text = JSON.stringify((window as unknown as { dataLayer: unknown[] }).dataLayer);
    expect(text).not.toMatch(/Ada|ada@example|Hello/);
  });

  it("never pushes generate_lead on a server error, a 2xx without ok, or a network failure", async () => {
    for (const impl of [
      () => Promise.resolve(Response.json({ error: "Enter a valid email." }, { status: 400 })),
      () => Promise.resolve(Response.json({}, { status: 200 })),
      () => Promise.reject(new Error("offline")),
    ]) {
      vi.stubGlobal("fetch", vi.fn().mockImplementation(impl));
      const { unmount } = render(<ContactForm />);
      await fill();
      await screen.findByRole("alert");
      unmount();
    }
    expect(leads()).toHaveLength(0);
  });

  it("a double submit posts once and counts one lead", async () => {
    let resolve!: (r: Response) => void;
    const fetchMock = vi.fn().mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<ContactForm />);
    await fill();
    const form = container.querySelector("form")!;
    form.requestSubmit(); // second submit while the first is in flight (e.g. Enter key)
    resolve(Response.json({ ok: true }));
    await screen.findByRole("status");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(leads()).toHaveLength(1);
  });
});
