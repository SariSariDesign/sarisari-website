import { buildLlmsTxt } from "@/lib/seo/llms";

/**
 * Generated at /llms.txt, like /robots.txt and /sitemap.xml. A route handler rather than a
 * file in /public so the list of pages comes from lib/seo/routes and can't drift from the
 * sitemap. Static: built once per deploy, no per-request work.
 */
export const dynamic = "force-static";

export function GET(): Response {
  return new Response(buildLlmsTxt(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
