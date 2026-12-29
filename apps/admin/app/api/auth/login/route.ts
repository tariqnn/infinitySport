import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_TTL_SECONDS,
  adminAuthConfigured,
  createAdminSession,
  isAdminEmailAllowed,
} from "../../../../lib/authSession";
import { hasSameRequestOrigin } from "../../../../lib/requestOrigin";
import { loadAccess } from "../../../../../../lib/staffAccess";
import { getFirebaseAuth } from "../../../../lib/firebase-admin";

const attempts = new Map<string, { count: number; resetAt: number }>();

export async function POST(request: NextRequest) {
  if (!hasSameRequestOrigin(request)) {
    return NextResponse.json({ error: "Request rejected" }, { status: 403 });
  }
  if (!adminAuthConfigured()) {
    return NextResponse.json({ error: "Admin sign-in is not configured on this server." }, { status: 503 });
  }

  const now = Date.now();
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").map((value) => value.trim());
  const key = request.headers.get("x-real-ip")?.trim() || forwarded?.at(-1) || "unknown";
  const record = attempts.get(key);
  if (record && record.resetAt > now && record.count >= 8) {
    return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  }

  let body: { idToken?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Sign-in could not be completed." }, { status: 400 });
  }
  const idToken = typeof body.idToken === "string" ? body.idToken.slice(0, 8192) : "";
  if (!idToken) {
    return NextResponse.json({ error: "Sign-in could not be completed." }, { status: 400 });
  }

  let email = "";
  let uid: string | undefined;
  let allowed = false;
  let waiting = false;
  try {
    const decoded = await getFirebaseAuth().verifyIdToken(idToken, true);
    email = decoded.email?.trim().toLowerCase() ?? "";
    if (email && isAdminEmailAllowed(email)) {
      allowed = true;
    } else if (email && !decoded.email_verified) {
      waiting = true;
    } else if (email) {
      uid = decoded.uid;
      allowed = Boolean((await loadAccess(getFirebaseAuth(), uid)).admin);
    }
  } catch {
    allowed = false;
  }
  if (!allowed) {
    attempts.set(key, record && record.resetAt > now ? { count: record.count + 1, resetAt: record.resetAt } : { count: 1, resetAt: now + 15 * 60_000 });
    return NextResponse.json({ error: waiting ? "Confirm your email first: press Forgot password and open the link we send you." : "This account does not have access to the admin console. Ask a manager to add you." }, { status: 401 });
  }

  attempts.delete(key);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, await createAdminSession(email, uid), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
