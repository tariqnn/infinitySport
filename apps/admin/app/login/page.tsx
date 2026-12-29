"use client";

import { LoginScreen } from "../../../../lib/LoginScreen";
import { sendFirebasePasswordReset, signInWithFirebaseEmail } from "../../lib/firebaseWebAuth";

export default function AdminLoginPage() {
  return <LoginScreen app="admin" photo="/hero-basketball.jpg" signIn={signInWithFirebaseEmail} sendReset={sendFirebasePasswordReset} />;
}
