import { NextRequest, NextResponse } from "next/server";
import { PORTAL_SESSION_COOKIE, verifyPortalSession } from "./lib/authSession";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/login" || pathname === "/api/auth/login" || pathname === "/api/auth/logout") {
    return NextResponse.next();
  }
  // These jobs validate CRON_SYNC_BOOKINGS_SECRET in their route handlers.
  // Keep authorized scheduler calls working without a browser portal cookie.
  if (pathname === "/api/cron/sync-db-bookings" || pathname === "/api/cron/sync-db-registrations") {
    return NextResponse.next();
  }

  // The AI helper proves itself with its own key in the route handler.
  if (pathname === "/api/ai-bridge") return NextResponse.next();
  // Families in the phone app prove themselves with their app sign-in in the route handler.
  if (pathname === "/api/family") return NextResponse.next();

  const token = request.cookies.get(PORTAL_SESSION_COOKIE)?.value;
  if (await verifyPortalSession(token)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Checking live access needs the Firebase server library.
  runtime: "nodejs",
  // Public files in /public (logos, fonts, and icons) must load before login.
  // API routes are always checked. File uploads check the sign-in themselves,
  // because this check would cut large files short before they arrive. The assistant
  // does too: now and then this check breaks a request that carries a recording.
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:avif|css|gif|ico|jpe?g|js|map|png|svg|webp|woff2?|ttf|otf|webmanifest)$).*)",
    "/api/((?!portal/(?:player-videos|cash-book-upload|shop-upload|assistant|assistant/voice)$).*)",
  ],
};
