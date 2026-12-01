import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

/** Consistent status colours: green = approved/done, amber = in review/AI checking, red = missing/returned/blocked, grey = not started. */
export const STATUS_TONE: Record<string, "green" | "amber" | "red" | "grey"> = {
  // checklist
  TODO: "grey", IN_PROGRESS: "amber", IN_REVIEW: "amber", DONE: "green", BLOCKED: "red", NOT_APPLICABLE: "grey",
  // documents
  UPLOADED: "amber", AI_CHECKING: "amber", AI_FLAGGED: "red", IN_HUMAN_REVIEW: "amber", APPROVED: "green", RETURNED: "red", MISSING: "red",
  // forms
  DRAFT: "grey", READY_FOR_REVIEW: "amber", SUBMITTED_BY_STUDENT: "green",
  // requests
  OPEN: "amber", WAITING_STUDENT: "red", RESOLVED: "green",
  // payments
  SCHEDULED: "grey", DUE: "red", PENDING: "amber", PAID: "green", FAILED: "red", REFUNDED: "grey",
  // rules
  PUBLISHED: "green", ARCHIVED: "grey",
};

export function StatusChip({ status, label }: { status: string; label?: string }) {
  const t = useTranslations("status");
  return (
    <Badge variant={STATUS_TONE[status] ?? "grey"} data-status={status}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {label ?? (t.has(status) ? t(status) : status)}
    </Badge>
  );
}
