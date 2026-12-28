import { NextRequest } from "next/server";

/** Validate browser Origin against the public host behind Hostinger's proxy. */
export function hasSameRequestOrigin(request: NextRequest): boolean {
  const rawOrigin = request.headers.get("origin");
  if (!rawOrigin) return true;

  try {
    const origin = new URL(rawOrigin);
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const expectedHost = forwardedHost || request.headers.get("host")?.trim() || request.nextUrl.host;
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const expectedProtocol = `${forwardedProto || request.nextUrl.protocol.replace(/:$/, "")}:`;
    const normalizedHost = new URL(`${expectedProtocol}//${expectedHost}`).host;
    return origin.host.toLowerCase() === normalizedHost.toLowerCase() && origin.protocol === expectedProtocol;
  } catch {
    return false;
  }
}
