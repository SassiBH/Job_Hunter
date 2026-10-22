import { NextResponse, type NextRequest } from "next/server";

// Send visitors without a session cookie to the login page. This only checks
// that the cookie exists (Proxy shouldn't touch the database); every API route
// validates the session itself (lib/auth/route.ts), so a fake cookie gets no data.
const SESSION_COOKIE = "jh_session";

export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const url = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  // Pages only: not the login page, API routes (they answer 401 themselves),
  // Next.js assets or files with an extension.
  matcher: ["/((?!login|api/|_next/|.*\\..*).*)"],
};
