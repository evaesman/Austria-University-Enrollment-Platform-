import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { FIELDS } from "@/server/quiz/quiz";

/** P2 program finder: filters live in the URL so results are shareable and work without JS. */
export const PAGE_SIZE = 10;
export const CITIES = ["Vienna", "Graz", "Innsbruck", "Linz", "Salzburg"] as const;

const opt = <T extends z.ZodTypeAny>(s: T) => s.optional().catch(undefined);
export const finderSchema = z.object({
  q: opt(z.string().trim().max(80)),
  field: opt(z.enum(FIELDS)),
  degree: opt(z.enum(["BACHELOR", "MASTER"])),
  language: opt(z.enum(["DE", "EN", "DE_EN"])),
  city: opt(z.enum(CITIES)),
  page: z.coerce.number().int().min(1).max(100).catch(1).default(1),
});
export type FinderFilter = z.infer<typeof finderSchema>;

export function parseFinder(sp: Record<string, string | string[] | undefined>): FinderFilter {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) || undefined;
  return finderSchema.parse({ q: one("q"), field: one("field"), degree: one("degree"), language: one("language"), city: one("city"), page: one("page") });
}

/** `nameIds`: programs whose (per-locale JSON) name matches `q`, from `idsMatchingName`. */
export function finderWhere(f: FinderFilter, nameIds: string[] = []): Prisma.ProgramWhereInput {
  const and: Prisma.ProgramWhereInput[] = [];
  if (f.field) and.push({ field: f.field });
  if (f.degree) and.push({ degree: f.degree });
  // "English" also matches bilingual programs; "German" too.
  if (f.language === "EN") and.push({ language: { in: ["EN", "DE_EN"] } });
  else if (f.language === "DE") and.push({ language: { in: ["DE", "DE_EN"] } });
  else if (f.language) and.push({ language: f.language });
  if (f.city) and.push({ university: { city: f.city } });
  if (f.q) and.push({ OR: [{ id: { in: nameIds } }, { university: { name: { contains: f.q, mode: "insensitive" } } }] });
  return and.length ? { AND: and } : {};
}

async function idsMatchingName(q: string) {
  const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  const rows = await db.$queryRaw<{ id: string }[]>`SELECT id FROM "Program" WHERE name::text ILIKE ${like}`;
  return rows.map((r) => r.id);
}

export async function listPrograms(f: FinderFilter) {
  const where = finderWhere(f, f.q ? await idsMatchingName(f.q) : []);
  const [total, programs] = await Promise.all([
    db.program.count({ where }),
    db.program.findMany({
      where,
      include: { university: true },
      orderBy: [{ university: { name: "asc" } }, { degree: "asc" }, { id: "asc" }],
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  return { total, programs, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export function getProgram(id: string) {
  return db.program.findUnique({ where: { id }, include: { university: true } });
}

export type Window = { start: string; end: string; admissionStart?: string; admissionEnd?: string; verify?: boolean };
export function programWindows(p: { applicationWindows: unknown }): [string, Window][] {
  const w = (p.applicationWindows ?? {}) as Record<string, Window>;
  return Object.entries(w).sort(([a], [b]) => a.localeCompare(b));
}
