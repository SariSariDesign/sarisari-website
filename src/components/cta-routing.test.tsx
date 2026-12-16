import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { pricing, retainers } from "@/content/site";
import { buildLlmsTxt } from "@/lib/seo/llms";
import { FooterCta } from "./FooterCta";
import { Nav } from "./Nav";
import { RetainerPanel } from "./RetainerPanel";

/** The general "book a call" buttons open the on-site /intro page in the same tab. */
describe("general booking buttons", () => {
  const tracked = (container: HTMLElement, label: string) => container.querySelector(`a[data-track="${label}"]`);

  it("nav: the desktop button goes to /intro in the same tab", () => {
    const { container } = render(<Nav />);
    const link = tracked(container, "nav_book_call");
    expect(link).toHaveAttribute("href", "/intro");
    expect(link).not.toHaveAttribute("target");
    expect(link).not.toHaveAttribute("rel");
  });

  it("nav: the mobile menu link goes to /intro in the same tab", () => {
    const view = render(<Nav />);
    fireEvent.click(view.getByRole("button", { name: "Menu" }));
    const link = tracked(view.container, "nav_menu_book_call");
    expect(link).toHaveAttribute("href", "/intro");
    expect(link).not.toHaveAttribute("target");
    expect(link).not.toHaveAttribute("rel");
  });

  it("closing band: goes to /intro in the same tab", () => {
    const { container } = render(<FooterCta />);
    const link = tracked(container, "footer_cta_book_call");
    expect(link).toHaveAttribute("href", "/intro");
    expect(link).not.toHaveAttribute("target");
  });

  it.each([
    ["Grow", retainers.tiers[0], "retainer_grow_book_call"],
    ["Scale", retainers.tiers[1], "retainer_scale_book_call"],
    ["unnamed panel", pricing.retainer, "retainer_scale_book_call"],
  ] as const)("retainer panel (%s): goes to /intro in the same tab", (_name, retainer, label) => {
    const { container } = render(<RetainerPanel retainer={retainer} />);
    const link = tracked(container, label);
    expect(link).toHaveAttribute("href", "/intro");
    expect(link).not.toHaveAttribute("target");
  });

  it("retainer panel: an offsite link still opens in a new tab", () => {
    const offsite = { ...pricing.retainer, cta: { label: "Book", href: "https://calendly.com/sarisari/design-plus" } };
    const { container } = render(<RetainerPanel retainer={offsite} />);
    expect(container.querySelector("a")).toHaveAttribute("target", "_blank");
  });

  it("llms.txt: 'Book a call' names the /intro page, not Calendly", () => {
    const body = buildLlmsTxt();
    expect(body).toContain("Book a call: https://www.sarisari.design/intro\n");
    expect(body).not.toContain("calendly.com");
  });
});
