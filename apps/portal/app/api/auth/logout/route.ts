import { NextRequest, NextResponse } from "next/server";
import { PORTAL_SESSION_COOKIE } from "../../../../lib/authSession";
import { hasSameRequestOrigin } from "../../../../lib/requestOrigin";

export async function POST(request: NextRequest) {
  if (!hasSameRequestOrigin(request)) return NextResponse.json({ error: "Request rejected" }, { status: 403 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(PORTAL_SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
