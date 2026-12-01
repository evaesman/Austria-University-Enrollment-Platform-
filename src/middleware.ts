import NextAuth from "next-auth";
import createIntlMiddleware from "next-intl/middleware";
import { NextResponse } from "next/server";
import { authConfig } from "./auth.config";
import { routing, locales } from "./i18n/routing";
import { canEnterPath, homeFor } from "./lib/permissions";
import type { Role } from "@prisma/client";

const intl = createIntlMiddleware(routing);
const { auth } = NextAuth(authConfig);

const PROTECTED = /^\/(app|office)(\/|$)/;
const AUTH_PAGES = /^\/(sign-in|sign-up)(\/|$)/;

export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const match = pathname.match(/^\/(ru|uk|en|de)(\/.*)?$/);
  const locale = match?.[1] ?? null;
  const rest = match?.[2] ?? "/";

  if (locale) {
    const user = req.auth?.user as { role?: Role } | undefined;
    if (PROTECTED.test(rest)) {
      if (!user?.role) {
        const url = new URL(`/${locale}/sign-in`, req.url);
        url.searchParams.set("callbackUrl", pathname + search);
        return NextResponse.redirect(url);
      }
      if (!canEnterPath(user.role, rest)) {
        return NextResponse.redirect(new URL(`/${locale}${homeFor(user.role)}`, req.url));
      }
    } else if (AUTH_PAGES.test(rest) && user?.role && !req.nextUrl.searchParams.has("switch")) {
      return NextResponse.redirect(new URL(`/${locale}${homeFor(user.role)}`, req.url));
    }
  }
  return intl(req);
});

export const config = {
  // Everything except API routes, Next internals and static files.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};

export { locales };
