// @vitest-environment node
import { describe, expect, it } from "vitest";
import { attributedBookingUrl, firstTouchUtm } from "./attribution";

describe("attribution on the server", () => {
  it("returns the plain link and no tags", () => {
    expect(attributedBookingUrl("https://calendly.com/sarisari/30min")).toBe("https://calendly.com/sarisari/30min");
    expect(firstTouchUtm()).toEqual({});
  });
});
