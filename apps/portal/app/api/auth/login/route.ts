import { NextRequest, NextResponse } from "next/server";
import {
  createPortalSession,
  portalAuthConfigured,
  PORTAL_SESSION_COOKIE,
  PORTAL_SESSION_TTL_SECONDS,
  verifyPortalCredentials,
} from "../../../../lib/authSession";
import { hasSameRequestOrigin } from "../../../../lib/requestOrigin";

const attempts = new Map<string, { count: number; resetAt: number }>();

export async function POST(request: NextRequest) {
  if (!hasSameRequestOrigin(request)) {
    return NextResponse.json({ error: "Request rejected" }, { status: 403 });
  }
  if (!portalAuthConfigured()) {
    return NextResponse.json({ error: "Portal sign-in is not configured on this server." }, { status: 503 });
  }

  const now = Date.now();
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").map((value) => value.trim());
  const key = request.headers.get("x-real-ip")?.trim() || forwarded?.at(-1) || "unknown";
  const record = attempts.get(key);
  if (record && record.resetAt > now && record.count >= 8) {
    return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  }

  let body: { username?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter your username and password." }, { status: 400 });
  }
  const username = typeof body.username === "string" ? body.username.slice(0, 120) : "";
  const password = typeof body.password === "string" ? body.password.slice(0, 256) : "";
  if (!username || !password || password.length > 256) {
    return NextResponse.json({ error: "Enter your username and password." }, { status: 400 });
  }

  if (!(await verifyPortalCredentials(username, password))) {
    attempts.set(key, record && record.resetAt > now ? { count: record.count + 1, resetAt: record.resetAt } : { count: 1, resetAt: now + 15 * 60_000 });
    return NextResponse.json({ error: "The username or password is incorrect." }, { status: 401 });
  }

  attempts.delete(key);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(PORTAL_SESSION_COOKIE, await createPortalSession(username.trim()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: PORTAL_SESSION_TTL_SECONDS,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
