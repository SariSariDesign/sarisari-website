import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { PRIVACY_CHOICE_KEY } from "@/lib/tracking";
import { PrivacyChoices } from "./PrivacyChoices";

describe("PrivacyChoices", () => {
  beforeEach(() => {
    localStorage.clear();
    (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  });

  it("turns tracking off, remembers it and says so", async () => {
    render(<PrivacyChoices />);
    const live = document.getElementById("privacy-choice-status")!;
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(live).toHaveTextContent("");
    await userEvent.setup().click(screen.getByRole("button", { name: /your privacy choices/i }));
    expect(localStorage.getItem(PRIVACY_CHOICE_KEY)).toBe("denied");
    expect(live).toHaveTextContent("Tracking off on this device");
  });

  it("shows the stored choice on a later page", async () => {
    localStorage.setItem(PRIVACY_CHOICE_KEY, "denied");
    render(<PrivacyChoices />);
    expect(await screen.findByText("Tracking off on this device")).toBeInTheDocument();
  });
});
