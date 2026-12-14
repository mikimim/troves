import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export const config = {
  matcher: ["/admin/:path*"],
};

export function middleware(request: NextRequest) {
  const expected = process.env.ADMIN_PASSWORD;
  // If no password is configured, leave admin open (dev convenience).
  if (!expected) return NextResponse.next();

  const authHeader = request.headers.get("authorization") ?? "";
  if (authHeader.startsWith("Basic ")) {
    const b64 = authHeader.slice("Basic ".length).trim();
    try {
      const decoded = atob(b64);
      const colon = decoded.indexOf(":");
      const password = colon === -1 ? decoded : decoded.slice(colon + 1);
      if (password === expected) return NextResponse.next();
    } catch {
      // fall through to 401
    }
  }

  return new NextResponse("Authentication required.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Troves Admin"' },
  });
}
