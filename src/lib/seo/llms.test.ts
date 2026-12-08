import { describe, expect, it } from "vitest";
import { GET } from "@/app/llms.txt/route";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { buildLlmsTxt } from "./llms";
import { indexableRoutes, SITE_DESCRIPTION, SITE_NAME, SITE_URL, type SiteRoute } from "./routes";
import { isPlaceholder } from "./schema";

/** Every markdown link in the file, as [text, url]. */
const links = (body: string) => [...body.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)].map((m) => [m[1], m[2]] as const);

describe("GET /llms.txt", () => {
  it("answers 200 with a plain-text content type", async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(await res.text()).toBe(buildLlmsTxt());
  });
});

describe("llms.txt content", () => {
  const body = buildLlmsTxt();
  const lines = body.split("\n");
  const urls = links(body).map(([, url]) => url);

  it("follows the llms.txt layout: H1 site name, blockquote summary, then H2 sections of links", () => {
    expect(lines[0]).toBe(`# ${SITE_NAME}`);
    expect(lines[2]).toBe(`> ${SITE_DESCRIPTION}`);
    expect(lines.filter((l) => l.startsWith("# "))).toHaveLength(1);
    expect(lines.filter((l) => l.startsWith("## "))).toEqual([
      "## Overview",
      "## Services",
      "## Work",
      "## Contact",
      "## Optional",
    ]);
    // Under the first H2, every non-blank line is a heading or a link item.
    const fromFirstSection = lines.slice(lines.findIndex((l) => l.startsWith("## ")));
    for (const l of fromFirstSection.filter((l) => l !== "")) expect(l).toMatch(/^(## \S|- \[[^\]]+\]\(https:\/\/)/);
    expect(body.endsWith("\n")).toBe(true);
  });

  it("lists every sitemap page exactly once", () => {
    const siteLinks = urls.filter((u) => u.startsWith(SITE_URL));
    expect([...siteLinks].sort()).toEqual(sitemap().map((e) => e.url).sort());
    expect(new Set(siteLinks).size).toBe(siteLinks.length);
  });

  it("links nothing robots.txt disallows and no page that is kept out of search", () => {
    const rules = robots().rules;
    const disallow = (Array.isArray(rules) ? rules : [rules]).flatMap((r) => r.disallow ?? []);
    expect(disallow.length).toBeGreaterThan(0);
    for (const url of urls.filter((u) => u.startsWith(SITE_URL))) {
      const path = `${new URL(url).pathname}/`;
      for (const prefix of disallow) expect(path.startsWith(prefix), `${url} vs ${prefix}`).toBe(false);
    }
    expect(body).not.toMatch(/\/start\b|\/thank-you|\/s\/|\/api\//);
  });

  it("describes each page with that page's own description, and adds no other copy", () => {
    for (const r of indexableRoutes) {
      const url = r.path === "/" ? SITE_URL : `${SITE_URL}${r.path}`;
      const line = lines.find((l) => l.includes(`](${url})`));
      expect(line, r.path).toBeDefined();
      expect(line).toBe(
        r.description
          ? `- [${r.kind === "case-study" ? `${r.label}: ${r.title}` : r.label}](${url}): ${r.description}`
          : `- [${r.label}](${url})`,
      );
    }
  });

  it("has no placeholder or draft text", () => {
    for (const l of lines.filter((l) => l !== "")) expect(isPlaceholder(l), l).toBe(false);
  });

  it("drops a placeholder description rather than printing it, and skips an empty section", () => {
    const draft: SiteRoute = { path: "/draft", kind: "service", title: "Draft", label: "Draft", description: "⚠️ drafted" };
    const out = buildLlmsTxt([draft]);
    expect(out).toContain(`- [Draft](${SITE_URL}/draft)\n`);
    expect(out).not.toContain("⚠");
    expect(out).not.toContain("## Work");
  });
});
