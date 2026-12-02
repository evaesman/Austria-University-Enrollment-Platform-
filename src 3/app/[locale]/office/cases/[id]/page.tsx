import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusChip } from "@/components/app/status-chip";
import { PageHeader, EmptyState } from "@/components/app/states";
import { FindingsList } from "@/components/documents/findings-list";
import { DocumentPreview } from "@/components/documents/preview";
import { ReviewPanel } from "@/components/documents/review-panel";
import { Uploader } from "@/components/documents/uploader";
import { AutoRefresh } from "@/components/documents/auto-refresh";
import { docsSignature } from "@/server/documents/signature";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { db } from "@/lib/db";
import { cn, formatEur, tr } from "@/lib/utils";
import { semesterLabel } from "@/lib/semester";
import { getOfficeCase, listAssignableAgents } from "@/server/cases/office-cases";
import { getCaseDocuments, latestChecks } from "@/server/documents/queries";
import type { DocCheckOutput } from "@/providers/ai";
import type { Finding } from "@/server/documents/service";
import { StaffChat } from "@/components/chat/chat-view";
import { conversationForCase, convResource, markRead, slaHours } from "@/server/chat/service";
import { listMessages, pendingDrafts } from "@/server/chat/queries";
import { conversationState } from "@/server/chat/state";
import { vaultDocsForCase } from "@/server/chat/vault";
import type { SessionUser } from "@/lib/session";
import { ensureForms } from "@/server/forms/service";
import { formDef, type FormData } from "@/server/forms/definitions";
import { FormReviewPanel } from "@/components/forms/form-review";
import { RequestThread } from "@/components/requests/thread";
import { RequestReply } from "@/components/requests/request-reply";
import { getTicket } from "@/server/requests/service";
import type { RequestType } from "@prisma/client";
import { StageControl } from "@/components/cases/stage-control";
import { AssignCase, CloseException, MarkException } from "@/components/cases/exception-controls";
import { TRACK_STAGES } from "@/lib/stages";
import { RefundForm } from "@/components/billing/refund-form";
import { ensureOrder } from "@/server/payments/service";

const TABS = ["overview", "checklist", "documents", "chat", "forms", "requests", "payments"] as const;
type Tab = (typeof TABS)[number];
const TEMPLATE_KEYS = ["blurry", "missingPages", "apostille", "translation", "nameMismatch", "wrongDocument"] as const;
const EXTRACTED_FIELDS = ["fullNameLatin", "fullNameNative", "dateOfBirth", "issueDate", "expiryDate", "issuingCountry", "documentLanguage", "hasApostille", "isTranslation", "documentNumberPresent", "confidence"] as const;

export default async function CaseViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ tab?: string; doc?: string; form?: string; req?: string }>;
}) {
  const { locale, id } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const user = await requireUser();
  const c = await getOfficeCase(user, id);
  if (!c) notFound();
  const t = await getTranslations("cases");
  const ts = await getTranslations("stages");
  const format = await getFormatter();
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "documents";
  const target = c.targetProgram ? `${tr(c.targetProgram.name, locale)} · ${c.targetProgram.university.name}` : c.targetErasmusPartner?.hostUniversityName;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2 w-fit">
        <Link href="/office/cases"><ArrowLeft />{t("back")}</Link>
      </Button>
      <PageHeader
        title={c.student.name || c.student.email}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge variant="grey">{t("trackLabel", { track: c.track })}</Badge>
            <span>{ts(c.stage)}</span>
            <span aria-hidden>·</span>
            <span>{target ?? "—"}</span>
            <span aria-hidden>·</span>
            <span>{semesterLabel(c.targetSemester, locale)}</span>
          </span>
        }
      />
      <nav aria-label={t("tabsLabel")} className="mb-6 flex gap-1 overflow-x-auto rounded-md bg-muted p-1">
        {TABS.map((k) => (
          <Link
            key={k}
            href={`/office/cases/${c.id}?tab=${k}`}
            aria-current={tab === k ? "page" : undefined}
            className={cn("whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium", tab === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            {t(`tabs.${k}`)}
          </Link>
        ))}
      </nav>

      {tab === "overview" && <Overview c={c} locale={locale} />}
      {tab === "checklist" && <ChecklistTab caseId={c.id} locale={locale} />}
      {tab === "documents" && <DocumentsTab c={c} selected={sp.doc} canReview={can(user, "document:review", c)} />}
      {tab === "chat" && <ChatTab caseId={c.id} studentName={c.student.name} user={user} />}
      {tab === "forms" && <FormsTab caseId={c.id} selected={sp.form} canReview={can(user, "form:review", c)} />}
      {tab === "requests" && <RequestsTab caseId={c.id} selected={sp.req} user={user} canAnswer={(type) => can(user, "request:answer", { studentId: c.studentId, assignedAgentId: c.assignedAgentId, kind: type })} />}
      {tab === "payments" && <PaymentsTab caseId={c.id} locale={locale} canRefund={can(user, "refund:approve")} />}
    </>
  );

  async function Overview({ c, locale }: { c: NonNullable<Awaited<ReturnType<typeof getOfficeCase>>>; locale: string }) {
    const tp = await getTranslations("profile");
    const canStage = can(user, "case:update", c);
    const p = c.student.profile;
    const rows: [string, React.ReactNode][] = [
      [t("overview.email"), c.student.email],
      [t("overview.language"), c.student.locale.toUpperCase()],
      [tp("citizenship"), p?.citizenship ?? "—"],
      [tp("protectionStatus"), p?.protectionStatus ?? "—"],
      [tp("passportName"), p?.passportName ?? "—"],
      [tp("dateOfBirth"), p?.dateOfBirth ? format.dateTime(p.dateOfBirth, { dateStyle: "medium", timeZone: "UTC" }) : "—"],
      [tp("educationLevel"), p?.educationLevel ?? "—"],
      [t("overview.package"), c.package ? `${tr(c.package.name, locale)} (${c.package.tier})` : "—"],
      [t("overview.agent"), c.assignedAgent?.name ?? t("unassigned")],
      [t("overview.handlerMode"), c.handlerMode],
    ];
    const te = await getTranslations("exceptions");
    const agents = can(user, "case:assign") ? await listAssignableAgents() : null;
    return (
      <Card>
        <CardContent className="flex flex-col gap-6 p-4 sm:p-6">
          {c.isException && (
            <div className="flex flex-col gap-2 rounded-md border border-status-red/30 bg-status-red-bg p-3" data-testid="exception-banner">
              <p className="text-sm font-medium text-status-red">{te("banner", { date: format.dateTime(c.exceptionAt ?? c.updatedAt, { dateStyle: "medium" }) })}</p>
              <p className="text-sm">{c.exceptionReason}</p>
              {can(user, "exceptions:read") && <CloseException caseId={c.id} canReturn={c.handlerMode !== "HUMAN"} />}
            </div>
          )}
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            {canStage && <StageControl caseId={c.id} stage={c.stage} stages={TRACK_STAGES[c.track]} />}
            {agents && <AssignCase caseId={c.id} current={c.assignedAgentId} agents={agents.map((a) => ({ value: a.id, label: a.name }))} />}
            {!c.isException && can(user, "case:exception", c) && <MarkException caseId={c.id} />}
          </div>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {rows.map(([k, v]) => (
              <div key={k} className="flex flex-col">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="text-sm">{v}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    );
  }
}

async function ChecklistTab({ caseId, locale }: { caseId: string; locale: string }) {
  const t = await getTranslations("checklist");
  const format = await getFormatter();
  const items = await db.checklistItem.findMany({ where: { caseId, deletedAt: null }, orderBy: [{ order: "asc" }, { createdAt: "asc" }] });
  return (
    <Card>
      <ul className="divide-y">
        {items.map((i) => (
          <li key={i.id} className={cn("flex flex-wrap items-center justify-between gap-2 p-3 text-sm", i.status === "NOT_APPLICABLE" && "opacity-60")} data-rule={i.ruleKey}>
            <span>
              <span className="font-medium">{tr(i.title, locale)}</span>
              <span className="ml-2 text-xs text-muted-foreground">{t(`category.${i.category}`)}{i.ruleKey ? ` · ${i.ruleKey}` : ""}</span>
            </span>
            <span className="flex items-center gap-2">
              {i.dueAt && <span className="text-xs text-muted-foreground">{format.dateTime(i.dueAt, { dateStyle: "medium" })}</span>}
              <StatusChip status={i.status} />
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

async function DocumentsTab({
  c,
  selected,
  canReview,
}: {
  c: NonNullable<Awaited<ReturnType<typeof getOfficeCase>>>;
  selected?: string;
  canReview: boolean;
}) {
  const t = await getTranslations("cases.documents");
  const td = await getTranslations("documents");
  const format = await getFormatter();
  const docs = await getCaseDocuments(c.id);
  const order = { AI_FLAGGED: 0, IN_HUMAN_REVIEW: 1, AI_CHECKING: 2, UPLOADED: 2, RETURNED: 3, APPROVED: 4 } as const;
  docs.sort((a, b) => order[a.status] - order[b.status]);
  const doc = docs.find((d) => d.id === selected) ?? docs[0];
  const checking = docs.some((d) => d.status === "AI_CHECKING" || d.status === "UPLOADED");
  const studentT = await getTranslations({ locale: c.student.locale, namespace: "documents.templates" });
  const templates = TEMPLATE_KEYS.map((k) => ({ key: k, label: (td as unknown as (k: string) => string)(`templateLabels.${k}`), text: studentT(k) }));

  if (!docs.length) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <EmptyState icon={FileText} title={t("empty")} />
        <Card><CardContent className="p-4 sm:p-4"><Uploader types={["PASSPORT", "DIPLOMA", "SCHOOL_CERTIFICATE", "OTHER"]} caseId={c.id} /></CardContent></Card>
      </div>
    );
  }
  const { ai, human, aiFindings } = latestChecks(doc!);
  const extracted = ai?.extracted as DocCheckOutput | null;
  const version = doc!.currentVersion;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[16rem_minmax(0,1fr)_22rem]">
      <AutoRefresh active={checking} signature={docsSignature(docs)} caseId={c.id} />
      <Card className="h-fit">
        <ul className="divide-y" data-testid="office-doc-list">
          {docs.map((d) => (
            <li key={d.id}>
              <Link
                href={`/office/cases/${c.id}?tab=documents&doc=${d.id}`}
                aria-current={d.id === doc!.id ? "true" : undefined}
                className={cn("flex flex-col items-start gap-1 p-3 text-sm hover:bg-muted/50", d.id === doc!.id && "bg-muted")}
                data-type={d.type}
              >
                <span className="font-medium">{td(`types.${d.type}`)}</span>
                <StatusChip status={d.status} />
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      <div className="flex min-w-0 flex-col gap-3">
        {version ? (
          <>
            <DocumentPreview versionId={version.id} mimeType={version.mimeType} title={td(`types.${doc!.type}`)} />
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span>{version.fileName}</span>
              <span>{format.dateTime(version.createdAt, { dateStyle: "medium", timeStyle: "short" })}</span>
              <a href={`/api/documents/${version.id}/view?download=1`} className="inline-flex items-center gap-1 text-primary hover:underline"><Download className="size-3" />{td("detail.download")}</a>
              <span>{t("viewsAudited")}</span>
            </div>
          </>
        ) : null}
      </div>

      <div className="flex flex-col gap-4" data-testid="doc-review" data-doc-type={doc!.type} data-status={doc!.status}>
        <Card>
          <CardHeader><CardTitle className="flex items-center justify-between gap-2 text-base">{t("aiCheck")}<StatusChip status={doc!.status} /></CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {ai ? (
              <>
                <FindingsList findings={aiFindings} emptyText={td("detail.noProblems")} />
                <p className="text-xs text-muted-foreground">{t("aiResult", { result: ai.result })}</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{td("detail.checking")}</p>
            )}
          </CardContent>
        </Card>
        {extracted && (
          <Card>
            <CardHeader><CardTitle className="text-base">{t("extracted")}</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm" data-testid="extracted">
                {EXTRACTED_FIELDS.map((f) => {
                  const v = extracted[f];
                  if (v === null || v === undefined) return null;
                  return (
                    <div key={f} className="contents">
                      <dt className="text-muted-foreground">{t(`fields.${f}`)}</dt>
                      <dd className="break-words">{typeof v === "boolean" ? (v ? "✓" : "✗") : String(v)}</dd>
                    </div>
                  );
                })}
              </dl>
            </CardContent>
          </Card>
        )}
        {human && (
          <Card>
            <CardContent className="p-4 text-sm sm:p-4">
              <p className="font-medium">{human.result === "PASS" ? t("approvedBy", { name: human.reviewer?.name ?? "—" }) : t("returnedBy", { name: human.reviewer?.name ?? "—" })}</p>
              {(human.findings as Finding[]).map((f, i) => <p key={i} className="mt-1 whitespace-pre-line">{f.message}</p>)}
            </CardContent>
          </Card>
        )}
        {canReview && ["AI_FLAGGED", "IN_HUMAN_REVIEW"].includes(doc!.status) && (
          <Card>
            <CardHeader><CardTitle className="text-base">{t("decision")}</CardTitle></CardHeader>
            <CardContent><ReviewPanel key={doc!.id} documentId={doc!.id} templates={templates} studentLocale={c.student.locale} /></CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

async function ChatTab({ caseId, studentName, user }: { caseId: string; studentName: string; user: SessionUser }) {
  const conv = await conversationForCase(caseId);
  const [{ messages, hasMore }, state, drafts, vaultDocs, sla] = await Promise.all([
    listMessages(conv, user),
    conversationState(conv),
    pendingDrafts(conv.id),
    vaultDocsForCase(caseId),
    slaHours(),
  ]);
  if (conv.unreadForAgent > 0) await markRead(user, conv);
  return (
    <StaffChat
      caseId={caseId}
      studentName={studentName}
      conversationId={conv.id}
      initialMessages={messages}
      initialHasMore={hasMore}
      initialState={state}
      initialDrafts={drafts}
      vaultDocs={vaultDocs}
      docHref={{ prefix: `/office/cases/${caseId}?tab=documents&doc=` }}
      slaHours={sla}
      canInternal={can(user, "chat:internalNote", convResource(conv))}
      canSetMode={can(user, "case:handlerMode", convResource(conv))}
    />
  );
}

async function FormsTab({ caseId, selected, canReview }: { caseId: string; selected?: string; canReview: boolean }) {
  const t = await getTranslations("forms");
  const format = await getFormatter();
  const forms = await ensureForms(caseId);
  if (!forms.length) return <EmptyState title={t("none")} body={t("noneStaff")} />;
  const form = forms.find((f) => f.id === selected) ?? forms.find((f) => f.status === "READY_FOR_REVIEW") ?? forms[0]!;
  const def = formDef(form.kind);
  const data = form.data as unknown as FormData;
  const ai = (form.aiData ?? { fields: {} }) as unknown as FormData;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[16rem_1fr]">
      <Card className="h-fit">
        <ul className="divide-y" data-testid="office-form-list">
          {forms.map((f) => (
            <li key={f.id}>
              <Link
                href={`/office/cases/${caseId}?tab=forms&form=${f.id}`}
                data-kind={f.kind}
                aria-current={f.id === form.id ? "page" : undefined}
                className={cn("flex flex-col items-start gap-1 p-3 text-sm hover:bg-muted", f.id === form.id && "bg-accent")}
              >
                <span className="font-medium">{t(`kinds.${f.kind}`)}</span>
                <StatusChip status={f.status} />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <Card data-testid="office-form" data-kind={form.kind} data-status={form.status}>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>{t(`kinds.${form.kind}`)}</CardTitle>
          <StatusChip status={form.status} />
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">{t("diff.field")}</th>
                  <th className="py-2 pr-3 font-medium">{t("diff.prefilled")}</th>
                  <th className="py-2 font-medium">{t("diff.current")}</th>
                </tr>
              </thead>
              <tbody>
                {def.fields.map((f) => {
                  const cur = data.fields[f.key];
                  const pre = ai.fields[f.key];
                  const changed = !!cur?.edited || (!pre && !!cur?.value && !f.computed);
                  const show = (v?: string | null) => (v && f.type === "select" && t.has(`options.${v}`) ? t(`options.${v}`) : v || "—");
                  return (
                    <tr key={f.key} className={cn("border-b align-top", cur?.edited && "bg-status-amber-bg/50")} data-field={f.key} data-edited={cur?.edited || undefined}>
                      <td className="py-2 pr-3 text-muted-foreground">{t(`fields.${f.key}`)}</td>
                      <td className="py-2 pr-3">{show(pre?.value)}{pre?.source && <span className="block text-[11px] text-muted-foreground">{pre.source}</span>}</td>
                      <td className="py-2 whitespace-pre-wrap">
                        {show(cur?.value)}
                        {cur?.edited && <span className="ml-2 text-[11px] font-medium text-status-amber">{t("diff.edited")}</span>}
                        {changed && !cur?.edited && <span className="ml-2 text-[11px] text-muted-foreground">{t("diff.byStudent")}</span>}
                        {f.computed && <span className="ml-2 text-[11px] text-muted-foreground">{t("diff.computed")}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {form.returnNote && <p className="text-sm text-status-red">{t("returnedNote")} {form.returnNote}</p>}
          {form.submittedAt && <p className="text-sm text-status-green">{t("submittedOn", { date: format.dateTime(form.submittedAt, { dateStyle: "medium" }) })}</p>}
          {form.status === "READY_FOR_REVIEW" && canReview && <FormReviewPanel formId={form.id} />}
          {form.status !== "READY_FOR_REVIEW" && <p className="text-sm text-muted-foreground">{t(`statusHintStaff.${form.status}`)}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

async function RequestsTab({ caseId, selected, user, canAnswer }: { caseId: string; selected?: string; user: SessionUser; canAnswer: (type: RequestType) => boolean }) {
  const t = await getTranslations("requests");
  const format = await getFormatter();
  const tickets = await db.requestTicket.findMany({ where: { caseId, deletedAt: null }, orderBy: [{ status: "asc" }, { updatedAt: "desc" }], include: { assignee: { select: { name: true } } } });
  if (!tickets.length) return <EmptyState title={t("empty")} body={t("emptyStaff")} />;
  const current = tickets.find((x) => x.id === selected) ?? tickets.find((x) => x.status === "OPEN") ?? tickets[0]!;
  const ticket = await getTicket(current.id);
  if (!ticket) return null;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_1fr]">
      <Card className="h-fit">
        <ul className="divide-y" data-testid="office-request-list">
          {tickets.map((r) => (
            <li key={r.id}>
              <Link
                href={`/office/cases/${caseId}?tab=requests&req=${r.id}`}
                data-type={r.type}
                aria-current={r.id === ticket.id ? "page" : undefined}
                className={cn("flex flex-col items-start gap-1 p-3 text-sm hover:bg-muted", r.id === ticket.id && "bg-accent")}
              >
                <span className="font-medium">{t(`types.${r.type}`)}</span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <StatusChip status={r.status} />
                  {format.dateTime(r.updatedAt, { dateStyle: "short" })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <Card data-testid="office-request" data-status={ticket.status}>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>{t(`types.${ticket.type}`)}</CardTitle>
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            {ticket.assignee && t("assignedTo", { name: ticket.assignee.name })}
            <StatusChip status={ticket.status} />
          </span>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <RequestThread ticket={ticket} viewerId={user.id} docHref={`/office/cases/${caseId}?tab=documents&doc=`} />
          {canAnswer(ticket.type) ? (
            <RequestReply requestId={ticket.id} staff currentStatus={ticket.status} />
          ) : (
            <p className="text-sm text-muted-foreground">{t("seniorOnly")}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

async function PaymentsTab({ caseId, locale, canRefund }: { caseId: string; locale: string; canRefund: boolean }) {
  const t = await getTranslations("billing");
  const format = await getFormatter();
  const order = await ensureOrder(caseId);
  if (!order) return <EmptyState title={t("noPackage")} body={t("noPackageStaff")} />;
  const eur = (c: number) => formatEur(c, locale);
  const refundable = order.payments.filter((p) => p.status === "PAID" && p.kind !== "REFUND");
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
      <Card data-testid="office-payments" data-order-status={order.status}>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>{tr(order.package.name, locale)} · {eur(order.totalCents)}</CardTitle>
          <StatusChip status={order.status} />
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">{t("payment")}</th>
                <th className="py-2 pr-3 font-medium">{t("amount")}</th>
                <th className="py-2 pr-3 font-medium">{t("status")}</th>
                <th className="py-2 font-medium">{t("invoice")}</th>
              </tr>
            </thead>
            <tbody>
              {order.payments.map((p) => (
                <tr key={p.id} className="border-b last:border-0" data-testid="office-payment-row" data-kind={p.kind} data-status={p.status}>
                  <td className="py-2 pr-3">
                    {t(`kinds.${p.kind}`)}
                    {p.kind === "REFUND" && p.description && <span className="block text-xs text-muted-foreground">{p.description.split(":").slice(2).join(":")}</span>}
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap">{eur(p.amountCents)}</td>
                  <td className="py-2 pr-3">
                    <StatusChip status={p.status} />
                    {p.paidAt && <span className="block text-xs text-muted-foreground">{format.dateTime(p.paidAt, { dateStyle: "medium" })}{p.provider ? ` · ${p.provider}` : ""}</span>}
                  </td>
                  <td className="py-2">
                    {p.invoice ? <a href={`/api/invoices/${p.invoice.id}`} className="text-primary hover:underline" download>{p.invoice.number}</a> : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <Card className="h-fit">
        <CardHeader><CardTitle className="text-base">{t("refund.title")}</CardTitle></CardHeader>
        <CardContent>
          {!canRefund ? (
            <p className="text-sm text-muted-foreground">{t("refund.seniorOnly")}</p>
          ) : refundable.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("refund.nothing")}</p>
          ) : (
            <RefundForm key={refundable.map((p) => p.id).join()} payments={refundable.map((p) => ({ id: p.id, label: `${t(`kinds.${p.kind}`)} · ${eur(p.amountCents)}`, amountCents: p.amountCents }))} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
