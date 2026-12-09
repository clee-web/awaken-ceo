import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = [
  "/dashboard",
  "/websites",
  "/campaigns",
  "/integrations",
  "/seo",
  "/organic",
  "/keywords",
  "/ai",
  "/content",
  "/backlinks",
  "/competitors",
  "/reports",
  "/billing",
  "/settings",
  "/admin",
  "/notifications",
  "/onboarding",
];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }
  const session = request.cookies.get("awaken_session")?.value;
  if (!session) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/websites/:path*",
    "/campaigns/:path*",
    "/integrations/:path*",
    "/seo/:path*",
    "/organic/:path*",
    "/keywords/:path*",
    "/ai/:path*",
    "/content/:path*",
    "/backlinks/:path*",
    "/competitors/:path*",
    "/reports/:path*",
    "/billing/:path*",
    "/settings/:path*",
    "/admin/:path*",
    "/notifications/:path*",
    "/onboarding/:path*",
  ],
};
