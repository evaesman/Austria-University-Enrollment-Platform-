import type { Prisma } from "@prisma/client";
import { SEED_RULES } from "../../src/server/rules/seed-rules";
import { applyRulesToCase } from "../../src/server/rules/service";
import type { SeedCtx } from "./seed";

export async function seedRules(ctx: SeedCtx) {
  for (const r of SEED_RULES) {
    await ctx.db.rule.create({
      data: {
        key: r.key,
        version: 1,
        status: "PUBLISHED",
        track: r.track,
        title: r.title,
        description: r.description,
        conditions: r.conditions as Prisma.InputJsonValue,
        produces: r.produces as Prisma.InputJsonValue,
        sourceUrl: r.sourceUrl,
        sourceName: r.sourceName,
        verify: !!r.verify,
        reviewIntervalDays: r.reviewIntervalDays ?? (r.verify ? 120 : 180),
        lastCheckedAt: new Date("2026-12-01T00:00:00Z"),
        ownerId: ctx.staff.rulesOwner.id,
      },
    });
  }
  // One rule overdue for review, so the "Due for review" filter has data in dev.
  await ctx.db.rule.updateMany({ where: { key: "A.ru.permit" }, data: { lastCheckedAt: new Date("2026-05-01T00:00:00Z"), reviewIntervalDays: 180 } });

  for (const s of ctx.students) await applyRulesToCase(s.caseId, { reason: "seed" });
}
