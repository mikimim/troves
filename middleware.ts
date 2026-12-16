import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export const config = {
  // Gate every route except Next.js internals and static assets. The matcher
  // negatively lists _next/* chunks, favicon, robots/sitemap, and common
  // image extensions — anything else (pages + API routes) runs through the
  // middleware and may hit the Basic-auth challenge.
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

function challenge(realm: string): NextResponse {
  return new NextResponse("Authentication required.", {
    status: 401,
    headers: { "WWW-Authenticate": `Basic realm="${realm}"` },
  });
}

export function middleware(request: NextRequest) {
  const sitePw = process.env.SITE_PASSWORD;
  const adminPw = process.env.ADMIN_PASSWORD;
  const isAdmin = request.nextUrl.pathname.startsWith("/admin");

  // Site-wide gate: when SITE_PASSWORD is set, every request must match it.
  // Leave unset in dev to keep the site open.
  if (sitePw && !checkBasic(request, sitePw)) {
    return challenge("Troves (preview)");
  }

  // Admin-specific gate on top of the site gate. Distinct realm so browsers
  // prompt separately when both passwords are set.
  if (isAdmin && adminPw && !checkBasic(request, adminPw)) {
    return challenge("Troves Admin");
  }

  return NextResponse.next();
}
