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

function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

async function signingKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export function portalAuthConfigured(): boolean {
  return Boolean(
    process.env.PORTAL_AUTH_USERNAME?.trim() &&
      process.env.PORTAL_AUTH_PASSWORD_HASH?.trim() &&
      (process.env.PORTAL_AUTH_SECRET?.length ?? 0) >= 32,
  );
}

export async function verifyPortalCredentials(username: string, password: string): Promise<boolean> {
  const expectedUsername = process.env.PORTAL_AUTH_USERNAME?.trim() ?? "";
  const encodedHash = process.env.PORTAL_AUTH_PASSWORD_HASH?.trim() ?? "";
  const parts = encodedHash.split("$");
  if (!portalAuthConfigured() || parts.length !== 4 || parts[0] !== "pbkdf2-sha256") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 210_000 || iterations > 1_000_000) return false;

  const providedUserBytes = encoder.encode(username.trim());
  const expectedUserBytes = encoder.encode(expectedUsername);
  const usernameMatches =
    providedUserBytes.length === expectedUserBytes.length &&
    constantTimeEqual(providedUserBytes, expectedUserBytes);

  try {
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    const derived = new Uint8Array(await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: base64UrlToBytes(parts[2]), iterations },
      key,
      base64UrlToBytes(parts[3]).length * 8,
    ));
    const expected = base64UrlToBytes(parts[3]);
    return usernameMatches && constantTimeEqual(derived, expected);
  } catch {
    return false;
  }
}

export async function createPortalSession(username: string): Promise<string> {
  const secret = process.env.PORTAL_AUTH_SECRET ?? "";
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify({
    app: "portal",
    username,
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
    const isValid = await crypto.subtle.verify("HMAC", await signingKey(secret), base64UrlToBytes(signature), encoder.encode(payload));
    if (!isValid) return false;
    const session = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as { app?: string; exp?: number };
    return session.app === "portal" && Number(session.exp) > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}
