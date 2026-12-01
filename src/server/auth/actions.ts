"use server";
import { AuthError } from "next-auth";
import { hash } from "@node-rs/argon2";
import { cookies, headers } from "next/headers";
import crypto from "node:crypto";
import { z } from "zod";
import { signIn } from "@/auth";
import { canEnterPath, homeFor } from "@/lib/permissions";
import { db } from "@/lib/db";
import { rateLimit, LIMITS } from "@/lib/rate-limit";
import { createCaseForStudent } from "@/server/cases/create-case";
import { trackEvent } from "@/server/analytics/track";
import { sendPasswordResetEmail, sendVerifyEmail } from "@/server/notifications/auth-emails";
import { signInSchema, signUpSchema, resetRequestSchema, resetPasswordSchema } from "@/lib/schemas/auth";

const appUrl = () => process.env.APP_URL || "http://localhost:3000";
const localeSchema = z.enum(["ru", "uk", "en", "de"]);

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

function safeCallback(cb: unknown, locale: string) {
  if (typeof cb === "string" && cb.startsWith("/") && !cb.startsWith("//")) return cb;
  return `/${locale}/app`;
}

export type ActionState = { error?: string; ok?: boolean; message?: string } | undefined;

export async function signInAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = localeSchema.catch("en").parse(form.get("locale"));
  const parsed = signInSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "invalidCredentials" };
  if (!rateLimit(`signin-ip:${await clientIp()}`, 30, 60_000).ok) return { error: "rateLimited" };
  // Pick the landing page by role, so staff don't pass through the student area.
  const existing = await db.user.findUnique({ where: { email: parsed.data.email.toLowerCase().trim() }, select: { role: true } });
  const home = `/${locale}${homeFor(existing?.role ?? "STUDENT")}`;
  const cb = form.get("callbackUrl");
  const cbPath = typeof cb === "string" ? cb.replace(/^\/(ru|uk|en|de)/, "") : "";
  const redirectTo = cb && existing && canEnterPath(existing.role, cbPath) ? safeCallback(cb, locale) : home;
  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      const code = (err as AuthError & { code?: string }).code;
      return { error: code === "rate_limited" ? "rateLimited" : "invalidCredentials" };
    }
    throw err; // NEXT_REDIRECT on success
  }
  return undefined;
}

export async function magicLinkAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = localeSchema.catch("en").parse(form.get("locale"));
  const email = z.string().email().safeParse(String(form.get("email") ?? "").toLowerCase().trim());
  if (!email.success) return { error: "invalidCredentials" };
  if (!rateLimit(`magic:${email.data}`, 3, 10 * 60_000).ok) return { error: "rateLimited" };
  const user = await db.user.findUnique({ where: { email: email.data } });
  if (!user || user.deletedAt) return { error: "noAccount" };
  try {
    await signIn("email", { email: email.data, redirect: false, redirectTo: safeCallback(form.get("callbackUrl"), locale) });
  } catch (err) {
    if (err instanceof AuthError) return { error: "invalidCredentials" };
    throw err;
  }
  return { ok: true, message: "verifyBody" };
}

export async function signUpAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = localeSchema.catch("en").parse(form.get("locale"));
  const parsed = signUpSchema.safeParse({
    name: form.get("name"),
    email: form.get("email"),
    password: form.get("password"),
    track: form.get("track"),
    packageId: form.get("packageId") || undefined,
    acceptTerms: form.get("acceptTerms") === "on" || form.get("acceptTerms") === "true",
  });
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { error: first?.path[0] === "acceptTerms" ? "mustAccept" : "invalidForm" };
  }
  if (!rateLimit(`signup:${await clientIp()}`, LIMITS.auth.limit, LIMITS.auth.windowMs).ok) return { error: "rateLimited" };
  const { name, password, track, packageId } = parsed.data;
  const email = parsed.data.email.toLowerCase().trim();
  if (await db.user.findUnique({ where: { email } })) return { error: "emailTaken" };

  const pkg = packageId ? await db.package.findFirst({ where: { id: packageId, track, active: true } }) : null;
  const passwordHash = await hash(password);
  const anonId = (await cookies()).get("anon_id")?.value;

  const user = await db.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: { email, name, passwordHash, role: "STUDENT", locale, profile: { create: {} } },
    });
    const c = await createCaseForStudent(u.id, track, pkg?.id ?? null, tx);
    if (anonId) {
      await tx.quizResult.updateMany({ where: { anonId, userId: null }, data: { userId: u.id } });
    }
    await tx.auditLog.create({ data: { actorId: u.id, action: "signup", entity: "User", entityId: u.id, diff: { caseId: c.id } } });
    return u;
  });

  await trackEvent("signup", { userId: user.id, anonId, track });
  if (pkg) await trackEvent("package_selected", { userId: user.id, track, props: { tier: pkg.tier } });
  await sendEmailVerification(user.id, email, locale);

  try {
    await signIn("credentials", { email, password, redirectTo: `/${locale}/app/profile?onboarding=1` });
  } catch (err) {
    if (err instanceof AuthError) return { error: "invalidCredentials" };
    throw err;
  }
  return undefined;
}

async function sendEmailVerification(userId: string, email: string, locale: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  await db.verificationToken.create({
    data: { identifier: `verify:${email}`, token: sha(token), expires: new Date(Date.now() + 7 * 86_400_000) },
  });
  await sendVerifyEmail(email, `${appUrl()}/${locale}/verify?token=${token}&email=${encodeURIComponent(email)}`);
}

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export async function verifyEmailToken(email: string, token: string): Promise<boolean> {
  const row = await db.verificationToken.findFirst({
    where: { identifier: `verify:${email.toLowerCase()}`, token: sha(token), expires: { gt: new Date() } },
  });
  if (!row) return false;
  await db.$transaction([
    db.user.update({ where: { email: email.toLowerCase() }, data: { emailVerified: new Date() } }),
    db.verificationToken.delete({ where: { token: row.token } }),
  ]);
  return true;
}

export async function requestPasswordResetAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = localeSchema.catch("en").parse(form.get("locale"));
  const parsed = resetRequestSchema.safeParse({ email: form.get("email") });
  if (!parsed.success) return { error: "invalidForm" };
  const email = parsed.data.email.toLowerCase().trim();
  if (!rateLimit(`reset:${email}`, 3, 10 * 60_000).ok) return { error: "rateLimited" };
  const user = await db.user.findUnique({ where: { email } });
  if (user && !user.deletedAt) {
    const token = crypto.randomBytes(32).toString("base64url");
    await db.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha(token), expiresAt: new Date(Date.now() + 3600_000) },
    });
    await sendPasswordResetEmail(email, `${appUrl()}/${locale}/reset-password?token=${token}`);
  }
  // Same answer whether or not the account exists.
  return { ok: true, message: "resetSent" };
}

export async function resetPasswordAction(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = resetPasswordSchema.safeParse({ token: form.get("token"), password: form.get("password") });
  if (!parsed.success) return { error: "invalidForm" };
  const row = await db.passwordResetToken.findUnique({ where: { tokenHash: sha(parsed.data.token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return { error: "verifyFailed" };
  await db.$transaction([
    db.user.update({ where: { id: row.userId }, data: { passwordHash: await hash(parsed.data.password) } }),
    db.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
  ]);
  return { ok: true, message: "resetDone" };
}
