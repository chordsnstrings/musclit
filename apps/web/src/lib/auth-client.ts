"use client";
import { createAuthClient } from "better-auth/react";
import { emailOTPClient, twoFactorClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  plugins: [
    emailOTPClient(),
    twoFactorClient(), // the login form sends admins on to /login/2fa
  ],
});
