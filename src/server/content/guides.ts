import { z } from "zod";
import type { Locale, Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export const guideFilterSchema = z.object({
  track: z.enum(["A", "B"]).optional().catch(undefined),
  citizenship: z.enum(["RU", "UA"]).optional().catch(undefined),
  q: z.string().trim().max(80).optional().catch(undefined),
});
export type GuideFilter = z.infer<typeof guideFilterSchema>;

/** Guides in the visitor's language. A guide for "everyone" (null track/citizenship) matches any filter. */
export function listGuides(locale: string, f: GuideFilter) {
  const and: Prisma.GuideArticleWhereInput[] = [{ locale: locale as Locale }];
  if (f.track) and.push({ OR: [{ track: f.track }, { track: null }] });
  if (f.citizenship) and.push({ OR: [{ citizenship: f.citizenship }, { citizenship: null }] });
  if (f.q) and.push({ OR: (["title", "summary", "body"] as const).map((k) => ({ [k]: { contains: f.q, mode: "insensitive" } })) });
  return db.guideArticle.findMany({ where: { AND: and }, orderBy: [{ track: "asc" }, { title: "asc" }] });
}

/** One guide; falls back to English when it isn't translated yet. */
export async function getGuide(slug: string, locale: string) {
  return (
    (await db.guideArticle.findUnique({ where: { slug_locale: { slug, locale: locale as Locale } } })) ??
    (await db.guideArticle.findUnique({ where: { slug_locale: { slug, locale: "en" } } }))
  );
}

/** P6: approved stories with consent. Dev samples never show in production. */
export function listStories(locale: string) {
  return db.story.findMany({
    where: {
      status: "APPROVED",
      consentGiven: true,
      deletedAt: null,
      ...(process.env.NODE_ENV === "production" && process.env.SHOW_DEV_SAMPLES !== "1" ? { isDevSample: false } : {}),
      OR: [{ locale: locale as Locale }, { locale: "en" }],
    },
    include: { author: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
}
