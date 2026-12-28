const encoder = new TextEncoder();
export const PORTAL_SESSION_COOKIE = "infinity_portal_session";
export const PORTAL_SESSION_TTL_SECONDS = 60 * 60 * 12;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  const result = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) result[index] = binary.charCodeAt(index);
  return result;
}

async function signingKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export function portalAuthConfigured(): boolean {
  return (process.env.PORTAL_AUTH_SECRET?.length ?? 0) >= 32 && Boolean(process.env.PORTAL_AUTH_ALLOWED_EMAILS?.trim());
}

export function isPortalEmailAllowed(email: string): boolean {
  const allowed = (process.env.PORTAL_AUTH_ALLOWED_EMAILS ?? "")
    .split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

export async function createPortalSession(email: string): Promise<string> {
  const secret = process.env.PORTAL_AUTH_SECRET ?? "";
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify({
    app: "portal",
    email: email.trim().toLowerCase(),
    exp: Math.floor(Date.now() / 1000) + PORTAL_SESSION_TTL_SECONDS,
  })));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(payload)));
  return `${payload}.${bytesToBase64Url(signature)}`;
}

export async function verifyPortalSession(token: string | undefined): Promise<boolean> {
  const secret = process.env.PORTAL_AUTH_SECRET ?? "";
  if (!token || !portalAuthConfigured()) return false;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return false;
  try {
    const valid = await crypto.subtle.verify("HMAC", await signingKey(secret), base64UrlToBytes(signature), encoder.encode(payload));
    if (!valid) return false;
    const session = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as { app?: string; email?: string; exp?: number };
    return session.app === "portal" && Number(session.exp) > Math.floor(Date.now() / 1000) && isPortalEmailAllowed(session.email ?? "");
  } catch {
    return false;
  }
}
