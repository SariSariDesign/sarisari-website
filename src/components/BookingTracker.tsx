"use client";

import { useEffect } from "react";
import { trackBookingOnce } from "@/lib/tracking";

/** Pushes `booking_success` once per booking from a /thank-you/<type> page. Renders nothing. */
export function BookingTracker({ type }: { type: string }) {
  useEffect(() => {
    trackBookingOnce(type, window.location.search);
  }, [type]);
  return null;
}
