import { describe, expect, it } from "vitest";
import { openGraphBase, pageMetadata, routeMetadata } from "./metadata";
import { getRoute, indexableRoutes } from "./seo/routes";

describe("pageMetadata", () => {
  const m = pageMetadata({ title: "Services", description: "What we do.", path: "/services" });

  it("sets the page's own title, description and canonical", () => {
    expect(m.title).toBe("Services");
    expect(m.description).toBe("What we do.");
    expect(m.alternates).toEqual({ canonical: "/services" });
  });

  it("overrides Open Graph and Twitter so pages don't unfurl as the homepage", () => {
    expect(m.openGraph).toMatchObject({ title: "Services", description: "What we do.", url: "/services" });
    expect(m.twitter).toMatchObject({ title: "Services", description: "What we do." });
  });

  it("references the generated link-preview image, which Next only auto-attaches at the root", () => {
    expect(m.openGraph).toMatchObject({ images: [{ url: "/opengraph-image" }] });
    expect(m.twitter).toMatchObject({ images: [{ url: "/opengraph-image" }] });
  });

  it("keeps the shared Open Graph base (siteName, type) since Next replaces the object", () => {
    expect(m.openGraph).toMatchObject({ siteName: openGraphBase.siteName, type: "website" });
  });
});

describe("routeMetadata", () => {
  it("gives every indexable route a canonical for its own path", () => {
    for (const r of indexableRoutes) {
      expect(routeMetadata(r.path).alternates, r.path).toEqual({ canonical: r.path });
    }
  });

  it("adds only the canonical on the homepage, so the layout's title, description and link preview still apply", () => {
    expect(routeMetadata("/")).toEqual({ alternates: { canonical: "/" } });
  });

  it("adds title and canonical on pages with no description of their own (privacy, terms)", () => {
    expect(routeMetadata("/privacy")).toEqual({ title: "Privacy Policy", alternates: { canonical: "/privacy" } });
    expect(routeMetadata("/terms")).toEqual({ title: "Terms & Conditions", alternates: { canonical: "/terms" } });
  });

  it("is the full pageMetadata set everywhere else, from the route's own title and description", () => {
    const r = getRoute("/services")!;
    expect(routeMetadata("/services")).toEqual(
      pageMetadata({ title: r.title, description: r.description!, path: "/services" }),
    );
  });

  it("refuses a page that isn't in the route list, so a noindex page can't pick up a canonical by accident", () => {
    expect(() => routeMetadata("/thank-you/call")).toThrow(/No indexable route/);
    expect(() => routeMetadata("/s/abc")).toThrow(/No indexable route/);
  });
});
