import { getFormatter, getTranslations } from "next-intl/server";
import { FileText } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import type { getTicket } from "@/server/requests/service";

/** Messages of a request, with attachments as vault links. Times in Vienna time (server render). */
export async function RequestThread({ ticket, viewerId, docHref }: { ticket: NonNullable<Awaited<ReturnType<typeof getTicket>>>; viewerId: string; docHref: string }) {
  const t = await getTranslations("requests");
  const format = await getFormatter();
  const ids = [...new Set(ticket.messages.flatMap((m) => m.attachments))];
  const versions = ids.length ? await db.documentVersion.findMany({ where: { id: { in: ids } }, select: { id: true, fileName: true, documentId: true } }) : [];
  return (
    <ol className="flex flex-col gap-3" data-testid="request-thread">
      {ticket.messages.map((m) => {
        const mine = m.author.id === viewerId;
        const call = m.body.match(/^\[call:([^\]]+)\]/);
        const text = m.body.replace(/^\[call:[^\]]+\]\n?/, "");
        return (
          <li key={m.id} className={cn("max-w-[85%] rounded-lg p-3 text-sm", mine ? "ml-auto bg-primary text-primary-foreground" : "bg-muted")} data-testid="request-message">
            <p className={cn("mb-1 text-xs", mine ? "text-primary-foreground/80" : "text-muted-foreground")}>
              {mine ? t("you") : m.author.name} · {format.dateTime(m.createdAt, { dateStyle: "medium", timeStyle: "short" })}
            </p>
            {call && <p className="mb-1 font-medium">{t("callBooked", { when: format.dateTime(new Date(call[1]!), { dateStyle: "full", timeStyle: "short" }) })}</p>}
            {text && <p className="whitespace-pre-wrap">{text}</p>}
            {m.attachments.length > 0 && (
              <ul className="mt-2 flex flex-col gap-1">
                {m.attachments.map((id) => {
                  const v = versions.find((x) => x.id === id);
                  return v ? (
                    <li key={id}>
                      <Link href={`${docHref}${v.documentId}`} className="inline-flex items-center gap-1 rounded bg-card px-2 py-1 text-foreground hover:underline">
                        <FileText className="size-3.5" aria-hidden />
                        {v.fileName}
                      </Link>
                    </li>
                  ) : null;
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
