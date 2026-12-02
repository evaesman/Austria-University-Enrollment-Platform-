"use client";
import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { FACT_KEYS, OPS, type Condition, type FactKey, type Op } from "@/server/rules/types";
import { cn } from "@/lib/utils";

const NUMERIC: FactKey[] = ["yearsOfUniversityStudy", "ageAtSemesterStart"];
const BOOLEAN: FactKey[] = ["nameMismatch", "uaTuitionWaiverActive"];

/** Suggested values per fact, shown as a datalist. */
const SUGGEST: Partial<Record<FactKey, string[]>> = {
  track: ["A", "B"],
  citizenship: ["RU", "UA"],
  protectionStatus: ["NONE", "UA_DISPLACED_BLUE_CARD", "OTHER"],
  educationLevel: ["SCHOOL_11Y", "COLLEGE_SPO", "BACHELOR", "SPECIALIST", "MASTER"],
  targetDegree: ["BACHELOR", "MASTER"],
  programLanguage: ["DE", "EN", "DE_EN"],
  germanLevel: ["A1", "A2", "B1", "B2", "C1", "C2"],
  englishLevel: ["A1", "A2", "B1", "B2", "C1", "C2"],
  universityKey: ["univie", "tuwien", "meduniwien", "wu", "unigraz", "uibk", "jku", "plus", "technikum"],
  homeUniversityKey: ["univie"],
  currentCountry: ["RU", "UA", "AT"],
};

function valueToText(c: { op: Op; value?: unknown }) {
  if (c.op === "in") return Array.isArray(c.value) ? c.value.join(", ") : "";
  if (c.value === undefined || c.value === null) return "";
  return String(c.value);
}

function textToValue(fact: FactKey, op: Op, text: string): unknown {
  if (op === "exists") return text === "false" ? false : undefined;
  const conv = (s: string) => (NUMERIC.includes(fact) ? Number(s) : BOOLEAN.includes(fact) ? s === "true" : s);
  if (op === "in") return text.split(",").map((s) => s.trim()).filter(Boolean).map(conv);
  return conv(text.trim());
}

export function ConditionsBuilder({ value, onChange, depth = 0, onRemove }: { value: Condition; onChange: (c: Condition) => void; depth?: number; onRemove?: () => void }) {
  const t = useTranslations("rules.builder");

  if ("all" in value || "any" in value) {
    const kind = "all" in value ? "all" : "any";
    const children = "all" in value ? value.all : value.any;
    const set = (list: Condition[]) => onChange(kind === "all" ? { all: list } : { any: list });
    return (
      <div className={cn("flex flex-col gap-2 rounded-md border p-3", depth % 2 ? "bg-muted/50" : "bg-card")} data-testid="cond-group">
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect
            aria-label={t("groupType")}
            className="h-9 w-auto"
            value={kind}
            onChange={(e) => onChange(e.target.value === "all" ? { all: children } : { any: children })}
          >
            <option value="all">{t("all")}</option>
            <option value="any">{t("any")}</option>
          </NativeSelect>
          <span className="text-xs text-muted-foreground">{t(kind === "all" ? "allHint" : "anyHint")}</span>
          {onRemove && (
            <Button type="button" size="icon" variant="ghost" className="ml-auto size-8" onClick={onRemove} aria-label={t("remove")}>
              <Trash2 />
            </Button>
          )}
        </div>
        {children.map((child, i) => (
          <ConditionsBuilder
            key={i}
            depth={depth + 1}
            value={child}
            onChange={(c) => set(children.map((x, j) => (j === i ? c : x)))}
            onRemove={() => set(children.filter((_, j) => j !== i))}
          />
        ))}
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => set([...children, { fact: "citizenship", op: "eq", value: "RU" }])} data-testid="cond-add">
            <Plus />{t("addCondition")}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => set([...children, { all: [] }])}>
            <Plus />{t("addGroup")}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => set([...children, { not: { fact: "citizenship", op: "eq", value: "RU" } }])}>
            <Plus />{t("addNot")}
          </Button>
        </div>
      </div>
    );
  }

  if ("not" in value) {
    return (
      <div className="flex flex-col gap-2 rounded-md border border-dashed p-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{t("not")}</span>
          {onRemove && (
            <Button type="button" size="icon" variant="ghost" className="ml-auto size-8" onClick={onRemove} aria-label={t("remove")}>
              <Trash2 />
            </Button>
          )}
        </div>
        <ConditionsBuilder depth={depth + 1} value={value.not} onChange={(c) => onChange({ not: c })} />
      </div>
    );
  }

  const leaf = value;
  const listId = `sugg-${leaf.fact}`;
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="cond-leaf">
      <NativeSelect aria-label={t("fact")} className="h-9 w-auto min-w-40" value={leaf.fact} onChange={(e) => onChange({ ...leaf, fact: e.target.value as FactKey })}>
        {FACT_KEYS.map((f) => (
          <option key={f} value={f}>{f}</option>
        ))}
      </NativeSelect>
      <NativeSelect aria-label={t("op")} className="h-9 w-auto" value={leaf.op} onChange={(e) => onChange({ ...leaf, op: e.target.value as Op, value: textToValue(leaf.fact, e.target.value as Op, valueToText(leaf)) })}>
        {OPS.map((o) => (
          <option key={o} value={o}>{t(`ops.${o}`)}</option>
        ))}
      </NativeSelect>
      {leaf.op !== "exists" || leaf.value === false ? (
        <>
          <Input
            aria-label={t("value")}
            className="h-9 w-48"
            list={listId}
            placeholder={leaf.op === "in" ? "A2, B1" : ""}
            defaultValue={valueToText(leaf)}
            key={`${leaf.fact}-${leaf.op}`}
            onBlur={(e) => onChange({ ...leaf, value: textToValue(leaf.fact, leaf.op, e.target.value) })}
          />
          <datalist id={listId}>
            {(SUGGEST[leaf.fact] ?? (BOOLEAN.includes(leaf.fact) ? ["true", "false"] : [])).map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </>
      ) : null}
      {onRemove && (
        <Button type="button" size="icon" variant="ghost" className="size-8" onClick={onRemove} aria-label={t("remove")}>
          <Trash2 />
        </Button>
      )}
    </div>
  );
}
