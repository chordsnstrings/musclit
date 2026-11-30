import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP, twoFactor } from "better-auth/plugins";
import { db, schema } from "@musclit/db";
import { sendCodeEmail } from "./email";

// Email + password, verified with 6-digit codes typed in the app (D27: iOS PWAs don't share logins with Safari,
// so links alone strand users). Keep plugins/additionalFields in sync with packages/db/better-auth.gen.ts.
export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true, requireEmailVerification: true, minPasswordLength: 8, autoSignIn: false },
  emailVerification: { autoSignInAfterVerification: true },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "user", input: false },
      reelsMade: { type: "number", defaultValue: 0, input: false },
      guideAckAt: { type: "date", required: false, input: false },
      logoKey: { type: "string", required: false, input: false },
      logoCorner: { type: "string", required: false, input: false },
    },
  },
  rateLimit: { enabled: true, window: 60, max: 30, storage: "memory" },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 600,
      sendVerificationOnSignUp: true,
      overrideDefaultEmailVerification: true,
      storeOTP: "hashed",
      async sendVerificationOTP({ email, otp, type }) {
        void sendCodeEmail(email, otp, type); // not awaited: avoids timing attacks (Better Auth guidance)
      },
    }),
    twoFactor({ issuer: "Musclit Admin" }), // TOTP; required for /admin (D57)
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
