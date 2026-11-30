// Only used to generate src/auth-schema.ts:  pnpm dlx @better-auth/cli generate --config better-auth.gen.ts --output src/auth-schema.ts
// Keep the plugins and additionalFields in sync with apps/web/src/lib/auth.ts.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { emailOTP, twoFactor } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/node-postgres";

export const auth = betterAuth({
  database: drizzleAdapter(drizzle(process.env.DATABASE_URL ?? "postgres://postgres@localhost:5432/musclit"), { provider: "pg" }),
  emailAndPassword: { enabled: true, requireEmailVerification: true },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "user", input: false },
      reelsMade: { type: "number", defaultValue: 0, input: false },
      guideAckAt: { type: "date", required: false, input: false },
      logoKey: { type: "string", required: false, input: false },
      logoCorner: { type: "string", required: false, input: false },
    },
  },
  plugins: [emailOTP({ async sendVerificationOTP() {} }), twoFactor()],
});
