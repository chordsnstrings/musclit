import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP, twoFactor } from "better-auth/plugins";
import { db, schema } from "@musclit/db";
import { recordSignupSource } from "./attribution";
import { deliver, sendCodeEmail } from "./email";
import { passwordChangedEmail, welcomeEmail } from "./emails";

// Email + password, verified with 6-digit codes typed in the app (D27: iOS PWAs don't share logins with Safari,
// so links alone strand users). Keep plugins/additionalFields in sync with packages/db/better-auth.gen.ts.
export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true, requireEmailVerification: true, minPasswordLength: 8, autoSignIn: false,
    onPasswordReset: async ({ user }) => { void deliver(user.email, passwordChangedEmail(), "password-changed"); },
  },
  emailVerification: {
    autoSignInAfterVerification: true,
    // Welcome once, when the sign-up code is accepted (this hook also runs for a change of email: no welcome then).
    afterEmailVerification: async (user, request) => {
      if (!request || new URL(request.url).pathname.endsWith("/verify-email")) void deliver(user.email, welcomeEmail(), "welcome");
    },
  },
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
  // Login limits are per visitor. Behind App Platform, x-forwarded-for holds a chain of addresses (Better Auth won't
  // pick one), so everyone shared one bucket; DO's edge puts the visitor's own address in do-connecting-ip.
  advanced: { ipAddress: { ipAddressHeaders: ["do-connecting-ip", "x-forwarded-for"] } },
  databaseHooks: {
    // Where the trainer first came from (marketing pages' first-party cookie), for /admin/funnel (D62).
    user: { create: { after: async (u, ctx) => { await recordSignupSource(u.id, ctx?.headers?.get("cookie") ?? ctx?.request?.headers.get("cookie")); } } },
  },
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
