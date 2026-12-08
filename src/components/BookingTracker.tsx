"use client";

import { useEffect } from "react";
import posthog from "posthog-js";
import { trackBookingOnce } from "@/lib/tracking";

/** Pushes `booking_success` once per booking from a /thank-you/<type> page. Renders nothing. */
export function BookingTracker({ type }: { type: string }) {
  useEffect(() => {
    if (trackBookingOnce(type, window.location.search)) {
      posthog.capture("booking_success", { booking_type: type });
    }
  }, [type]);
  return null;
}
