import { cn, initials } from "@/lib/utils";

export function Avatar({ name, className, ai = false }: { name: string; className?: string; ai?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        ai ? "bg-accent text-accent-foreground" : "bg-muted text-foreground",
        className,
      )}
    >
      {ai ? "AI" : initials(name) || "?"}
    </span>
  );
}
