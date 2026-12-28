const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "AIzaSyD9zXb_5drVmFPNPxqD14awK02DgspcWH8";

async function firebaseRequest(path: string, body: Record<string, string>) {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/${path}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const result = await response.json().catch(() => ({})) as { idToken?: string; error?: { message?: string } };
  if (!response.ok) {
    const code = result.error?.message ?? "";
    const messages: Record<string, string> = {
      INVALID_LOGIN_CREDENTIALS: "Email or password is incorrect.",
      EMAIL_NOT_FOUND: "Email or password is incorrect.",
      INVALID_PASSWORD: "Email or password is incorrect.",
      USER_DISABLED: "This Firebase account is disabled.",
      TOO_MANY_ATTEMPTS_TRY_LATER: "Too many attempts. Wait a while and try again.",
      OPERATION_NOT_ALLOWED: "Email and password sign-in is not enabled in Firebase yet.",
    };
    throw new Error(messages[code] ?? "Firebase sign-in failed. Please try again.");
  }
  return result;
}

export async function signInWithFirebaseEmail(email: string, password: string): Promise<string> {
  const result = await firebaseRequest("accounts:signInWithPassword", { email, password, returnSecureToken: "true" });
  if (!result.idToken) throw new Error("Firebase did not return a sign-in token.");
  return result.idToken;
}

export async function sendFirebasePasswordReset(email: string): Promise<void> {
  await firebaseRequest("accounts:sendOobCode", { requestType: "PASSWORD_RESET", email });
}
