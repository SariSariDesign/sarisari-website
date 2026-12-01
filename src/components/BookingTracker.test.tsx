import { render } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { resetBookingGuardForTests } from "@/lib/tracking";
import { BookingTracker } from "./BookingTracker";

const bookings = () =>
  ((window as unknown as { dataLayer: Record<string, unknown>[] }).dataLayer ?? []).filter(
    (e) => e.event === "booking_success",
  );

describe("BookingTracker", () => {
  beforeEach(() => {
    localStorage.clear();
    resetBookingGuardForTests();
    (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  });

  it("pushes booking_success once, even under Strict Mode's double effects", () => {
    render(
      <StrictMode>
        <BookingTracker type="design-plus" />
      </StrictMode>,
    );
    expect(bookings()).toEqual([{ event: "booking_success", booking_type: "design-plus" }]);
  });

  it("does not push again on reload", () => {
    const first = render(<BookingTracker type="call" />);
    first.unmount();
    resetBookingGuardForTests(); // a reload starts a fresh JS context; only localStorage remains
    render(<BookingTracker type="call" />);
    expect(bookings()).toHaveLength(1);
  });
});
