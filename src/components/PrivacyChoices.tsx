"use client";

import { useEffect, useState } from "react";
import { hasOptedOut, optOutOfTracking } from "@/lib/tracking";

/**
 * Footer "Your privacy choices". One click turns off analytics and ad cookies on this device
 * (Consent Mode: all four signals denied) and remembers it; the boot script in the root layout
 * re-applies it before GTM loads on every later page. Styled like the footer's legal links;
 * the confirmation uses the copyright line's colour.
 */
export function PrivacyChoices() {
  const [off, setOff] = useState(false);

  // Read storage after mount so server and client render the same first frame.
  useEffect(() => setOff(hasOptedOut()), []);

  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <button
        type="button"
        data-track="footer_privacy_choices"
        aria-describedby="privacy-choice-status"
        onClick={() => {
          optOutOfTracking();
          setOff(true);
        }}
        className="ds-label text-label text-neutral-400 hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-300"
      >
        Your privacy choices
      </button>
      {/* aria-live, not role="status": pages already own their status region (e.g. the contact form). */}
      <span id="privacy-choice-status" aria-live="polite" className="text-neutral-600">
        {off ? "Tracking off on this device" : ""}
      </span>
    </span>
  );
}
