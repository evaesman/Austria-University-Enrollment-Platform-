import { z } from "zod";
import { conditionSchema, producesSchema } from "@/server/rules/types";

const localized = z.object({ en: z.string().min(1), ru: z.string().min(1), uk: z.string().min(1), de: z.string().min(1) });

export const ruleInputSchema = z.object({
  id: z.string().optional(),
  key: z.string().regex(/^[AB]\.[a-z0-9_.]+$/, "key like A.something"),
  track: z.enum(["A", "B"]),
  title: localized,
  description: localized,
  conditions: conditionSchema,
  produces: producesSchema,
  sourceUrl: z.string().url(),
  sourceName: z.string().min(1),
  ownerId: z.string().nullable().optional(),
  reviewIntervalDays: z.number().int().min(7).max(730),
  verify: z.boolean(),
});
export type RuleFormInput = z.infer<typeof ruleInputSchema>;
