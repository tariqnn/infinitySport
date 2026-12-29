"use client";

import { LoginScreen } from "../../../../lib/LoginScreen";
import { sendFirebasePasswordReset, signInWithFirebaseEmail } from "../../lib/firebaseWebAuth";

export default function PortalLoginPage() {
  return <LoginScreen app="portal" photo="/infinity-arena-atmosphere.png" signIn={signInWithFirebaseEmail} sendReset={sendFirebasePasswordReset} />;
}
