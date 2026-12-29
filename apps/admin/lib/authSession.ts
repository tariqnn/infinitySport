import { currentRole } from "../../../lib/staffAccess";

const encoder = new TextEncoder();
export const ADMIN_SESSION_COOKIE = "infinity_admin_session";
export const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 12;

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

export function adminAuthConfigured(): boolean {
  return (process.env.ADMIN_AUTH_SECRET?.length ?? 0) >= 32 && Boolean(process.env.ADMIN_AUTH_ALLOWED_EMAILS?.trim());
}

export function adminOwnerEmails(): string[] {
  return (process.env.ADMIN_AUTH_ALLOWED_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
}

export function isAdminEmailAllowed(email: string): boolean {
  return adminOwnerEmails().includes(email.trim().toLowerCase());
}

export async function createAdminSession(email: string, uid?: string): Promise<string> {
  const secret = process.env.ADMIN_AUTH_SECRET ?? "";
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify({
    app: "admin",
    email: email.trim().toLowerCase(),
    ...(uid ? { uid } : {}),
    exp: Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SECONDS,
  })));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(payload)));
  return `${payload}.${bytesToBase64Url(signature)}`;
}

export type AdminSession = { email: string; uid?: string };

/** Owners are checked against the server settings, everyone else against their live access. */
export async function readAdminSession(token: string | undefined): Promise<AdminSession | null> {
  const secret = process.env.ADMIN_AUTH_SECRET ?? "";
  if (!token || !adminAuthConfigured()) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;
  try {
    const valid = await crypto.subtle.verify("HMAC", await signingKey(secret), base64UrlToBytes(signature), encoder.encode(payload));
    if (!valid) return null;
    const session = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as { app?: string; email?: string; uid?: string; exp?: number };
    if (session.app !== "admin" || !session.email || !(Number(session.exp) > Math.floor(Date.now() / 1000))) return null;
    if (!session.uid) return isAdminEmailAllowed(session.email) ? { email: session.email } : null;
    const role = await currentRole(async () => (await import("./firebase-admin")).getFirebaseAuth(), session.uid, "admin");
    return role ? { email: session.email, uid: session.uid } : null;
  } catch {
    return null;
  }
}

export async function verifyAdminSession(token: string | undefined): Promise<boolean> {
  return Boolean(await readAdminSession(token));
}
