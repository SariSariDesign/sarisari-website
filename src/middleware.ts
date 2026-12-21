import { NextResponse, type NextRequest } from "next/server";
import { geoConsentFor } from "@/lib/consent-regions";

export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  const consent = geoConsentFor(request.headers.get("x-vercel-ip-country"));
  if (consent) {
    response.cookies.set("ss_geo_consent", consent, {
      path: "/",
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    });
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!(?:_next/static|_next/image|ingest|api|favicon|robots|sitemap)(?:/|$)|.*\\.[^/]+$).*)",
  ],
};
