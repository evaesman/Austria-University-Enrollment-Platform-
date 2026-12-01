import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { verify } from "@node-rs/argon2";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { db } from "@/lib/db";
import { rateLimit, LIMITS } from "@/lib/rate-limit";
import { sendMagicLinkEmail } from "@/server/notifications/auth-emails";

class RateLimited extends CredentialsSignin {
  code = "rate_limited";
}

const credentialsSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(db),
  providers: [
    Credentials({
      id: "credentials",
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase().trim();
        if (!rateLimit(`auth:${email}`, LIMITS.auth.limit, LIMITS.auth.windowMs).ok) throw new RateLimited();
        const user = await db.user.findUnique({ where: { email } });
        if (!user || !user.passwordHash || user.deletedAt) return null;
        const ok = await verify(user.passwordHash, parsed.data.password);
        if (!ok) return null;
        return { id: user.id, email: user.email, name: user.name, role: user.role, locale: user.locale };
      },
    }),
    {
      id: "email",
      type: "email",
      name: "Email",
      from: process.env.EMAIL_FROM,
      maxAge: 60 * 30,
      options: {},
      async sendVerificationRequest({ identifier, url }) {
        await sendMagicLinkEmail(identifier, url);
      },
    },
  ],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account }) {
      if (account?.provider === "email") {
        // Magic links only for existing, non-deleted accounts (sign-up goes through the form).
        const existing = await db.user.findUnique({ where: { email: (user.email ?? "").toLowerCase() } });
        if (!existing || existing.deletedAt) return "/en/sign-in?error=NoAccount";
      }
      return true;
    },
    async jwt(params) {
      const token = await authConfig.callbacks.jwt(params);
      // Email provider users come from the adapter without role/locale: load them.
      if (params.user && params.account?.provider === "email") {
        const u = await db.user.findUnique({ where: { id: params.user.id! } });
        if (u) {
          token.role = u.role;
          token.locale = u.locale;
          token.name = u.name;
        }
      }
      return token;
    },
  },
});
