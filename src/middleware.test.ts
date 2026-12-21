import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { geoConsentFor } from "./lib/consent-regions";
import { middleware } from "./middleware";

describe("geoConsentFor", () => {
  it.each(["DE", "GB", "CH", "NO", "de"])("denies %s", (country) => {
    expect(geoConsentFor(country)).toBe("denied");
  });
  it.each(["US", "PH", "ph"])("grants %s", (country) => {
    expect(geoConsentFor(country)).toBe("granted");
  });
  it.each([null, ""])("ignores %s", (country) => {
    expect(geoConsentFor(country)).toBeNull();
  });
});

describe("middleware", () => {
  it.each([
    ["https", "GB", "denied"],
    ["http", "US", "granted"],
  ])("sets a readable session cookie over %s for %s", (protocol, country, value) => {
    const request = new NextRequest(`${protocol}://example.com/`, {
      headers: { "x-vercel-ip-country": country },
    });
    const cookie = middleware(request).headers.get("set-cookie");
    expect(cookie).toContain(`ss_geo_consent=${value}`);
    expect(cookie).toContain("Path=/");
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).not.toMatch(/HttpOnly|Max-Age|Expires/i);
    expect(cookie?.includes("Secure")).toBe(protocol === "https");
  });

  it("omits the cookie without a country header", () => {
    const response = middleware(new NextRequest("https://example.com/"));
    expect(response.headers.has("set-cookie")).toBe(false);
  });
});
