import { pageGraph, serializeJsonLd } from "@/lib/seo/schema";

/**
 * The page's structured data, server-rendered into the HTML as one JSON-LD script.
 * Invisible to visitors. `path` must be a page listed in lib/seo/routes.ts.
 */
export function JsonLd({ path }: { path: string }) {
  return (
    <script
      type="application/ld+json"
      // Our own content serialised by serializeJsonLd, which escapes "<".
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageGraph(path)) }}
    />
  );
}
