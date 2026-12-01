import type { NextAuthConfig } from "next-auth";
import type { Role } from "@prisma/client";

/**
 * Edge-safe part of the Auth.js config (used by middleware). Providers that need
 * Node APIs (argon2, Prisma) are added in auth.ts.
 */
export const authConfig = {
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  pages: { signIn: "/en/sign-in", verifyRequest: "/en/verify", error: "/en/sign-in" },
  providers: [],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        const u = user as { id?: string; role?: Role; locale?: string; name?: string | null };
        token.uid = u.id;
        token.role = u.role ?? "STUDENT";
        token.locale = u.locale ?? "en";
      }
      if (trigger === "update" && session && typeof session === "object") {
        const s = session as { locale?: string; name?: string };
        if (s.locale) token.locale = s.locale;
        if (s.name) token.name = s.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.uid as string;
        session.user.role = token.role as Role;
        session.user.locale = (token.locale as string) ?? "en";
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
