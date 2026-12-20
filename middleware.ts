import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME, sessionToken } from "@/lib/site-auth";

export const config = {
  // Gate every route except Next.js internals and static assets. The matcher
  // negatively lists _next/* chunks, favicon, robots/sitemap, and common
  // image extensions — anything else (pages + API routes) runs through the
  // middleware.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico|txt|xml)).*)",
  ],
};

function checkBasic(request: NextRequest, password: string): boolean {
  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Basic ")) return false;
  try {
    const decoded = atob(authHeader.slice("Basic ".length).trim());
    const colon = decoded.indexOf(":");
    const provided = colon === -1 ? decoded : decoded.slice(colon + 1);
    return provided === password;
  } catch {
    return false;
  }
}

function basicChallenge(realm: string): NextResponse {
  return new NextResponse("Authentication required.", {
    status: 401,
    headers: { "WWW-Authenticate": `Basic realm="${realm}"` },
  });
}

export async function middleware(request: NextRequest) {
  const sitePw = process.env.SITE_PASSWORD;
  const adminPw = process.env.ADMIN_PASSWORD;
  const { pathname, search } = request.nextUrl;
  const isAdmin = pathname.startsWith("/admin");
  const isSignin = pathname === "/signin" || pathname.startsWith("/signin/");
  // Policy pages are intentionally accessible without signing in — users
  // should be able to review our privacy practices before deciding to
  // enter the preview.
  const isPolicy =
    pathname === "/privacy" ||
    pathname === "/terms" ||
    pathname === "/do-not-sell";

  // Site-wide cookie gate. Basic auth is unreliable on mobile browsers
  // (they often render the 401 body instead of popping a prompt), so this
  // redirects unauthenticated visitors to /signin, which hosts a normal
  // form. The cookie's value is sha256(SITE_PASSWORD), so rotating the
  // password invalidates all outstanding cookies.
  if (sitePw && !isSignin && !isPolicy) {
    const cookie = request.cookies.get(AUTH_COOKIE_NAME)?.value ?? "";
    const expected = await sessionToken(sitePw);
    if (cookie !== expected) {
      const url = new URL("/signin", request.url);
      if (pathname !== "/") url.searchParams.set("next", pathname + search);
      return NextResponse.redirect(url);
    }
  }

  // Admin gate stays on Basic auth — you're the only user and testing from
  // desktop, so the mobile prompt quirk doesn't apply.
  if (isAdmin && adminPw && !checkBasic(request, adminPw)) {
    return basicChallenge("Troves Admin");
  }

  return NextResponse.next();
}
