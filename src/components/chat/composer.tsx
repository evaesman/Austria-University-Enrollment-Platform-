"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { FileText, Loader2, Paperclip, Send, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type VaultDoc = { versionId: string; documentId: string; fileName: string; type: string };
export type Outgoing = { body: string; attachments: string[]; internal: boolean };

const ACCEPT = "application/pdf,image/jpeg,image/png,image/heic,.heic";

export const Composer = React.forwardRef<
  { setText: (s: string) => void; focus: () => void },
  {
    onSend: (o: Outgoing) => Promise<boolean>;
    vaultDocs: VaultDoc[];
    chips?: string[];
    canInternal?: boolean;
    caseId?: string;
    disabled?: boolean;
    banner?: React.ReactNode;
  }
>(function Composer({ onSend, vaultDocs, chips, canInternal, caseId, disabled, banner }, ref) {
  const t = useTranslations("chat");
  const td = useTranslations("documents.types");
  const [text, setText] = React.useState("");
  const [internal, setInternal] = React.useState(false);
  const [attached, setAttached] = React.useState<VaultDoc[]>([]);
  const [extraDocs, setExtraDocs] = React.useState<VaultDoc[]>([]);
  const [sending, setSending] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [vaultOpen, setVaultOpen] = React.useState(false);
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const area = React.useRef<HTMLTextAreaElement>(null);
  const file = React.useRef<HTMLInputElement>(null);
  const allDocs = React.useMemo(() => [...extraDocs, ...vaultDocs.filter((d) => !extraDocs.some((e) => e.versionId === d.versionId))], [extraDocs, vaultDocs]);

  React.useImperativeHandle(ref, () => ({
    setText: (s: string) => {
      setText(s);
      requestAnimationFrame(() => area.current?.focus());
    },
    focus: () => area.current?.focus(),
  }));

  const submit = async (body = text, opts: { keepText?: boolean } = {}) => {
    if (sending || disabled) return;
    if (!body.trim() && !attached.length) return;
    setSending(true);
    const ok = await onSend({ body, attachments: attached.map((a) => a.versionId), internal });
    setSending(false);
    if (ok) {
      if (!opts.keepText) setText("");
      setAttached([]);
      setInternal(false);
    }
  };

  const upload = async (f: File) => {
    if (f.size > 20 * 1024 * 1024) {
      toast.error(t("errors.tooLarge"));
      return;
    }
    setUploading(true);
    const fd = new FormData();
    fd.set("file", f);
    fd.set("type", "OTHER");
    if (caseId) fd.set("caseId", caseId);
    try {
      const res = await fetch("/api/documents/upload", { method: "POST", body: fd });
      const data = (await res.json()) as { ok: boolean; documentId?: string; versionId?: string; error?: string };
      if (!data.ok || !data.versionId || !data.documentId) {
        toast.error(t("errors.upload"));
        return;
      }
      const doc = { versionId: data.versionId, documentId: data.documentId, fileName: f.name, type: "OTHER" };
      setExtraDocs((d) => [doc, ...d]);
      setAttached((a) => [...a, doc]);
    } catch {
      toast.error(t("errors.upload"));
    } finally {
      setUploading(false);
      if (file.current) file.current.value = "";
    }
  };

  return (
    <div className="flex flex-col gap-2 border-t bg-card p-3">
      {banner}
      {chips && chips.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1" data-testid="quick-chips">
          {chips.map((c) => (
            <Button key={c} type="button" variant="outline" size="sm" className="shrink-0 rounded-full" disabled={sending || disabled} onClick={() => submit(c, { keepText: true })}>
              {c}
            </Button>
          ))}
        </div>
      )}
      {attached.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {attached.map((a) => (
            <li key={a.versionId} className="flex items-center gap-1.5 rounded-md border bg-muted px-2 py-1 text-xs">
              <FileText className="size-3.5" aria-hidden />
              <span className="max-w-48 truncate">{a.fileName}</span>
              <button type="button" aria-label={t("removeAttachment", { name: a.fileName })} onClick={() => setAttached((x) => x.filter((y) => y.versionId !== a.versionId))}>
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label={t("attach")} disabled={uploading || disabled} data-testid="chat-attach">
              {uploading ? <Loader2 className="animate-spin" /> : <Paperclip />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem
              onSelect={() => {
                setPicked(new Set(attached.map((a) => a.versionId)));
                setVaultOpen(true);
              }}
            >
              <FileText />
              {t("attachFromVault")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => file.current?.click()}>
              <Upload />
              {t("uploadNew")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <input
          ref={file}
          type="file"
          accept={ACCEPT}
          className="hidden"
          data-testid="chat-upload-input"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
          }}
        />
        <label className="sr-only" htmlFor="chat-input">{t("composerLabel")}</label>
        <Textarea
          id="chat-input"
          ref={area}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          rows={1}
          maxLength={4000}
          placeholder={internal ? t("internalPlaceholder") : t("placeholder")}
          className={cn("max-h-40 min-h-10 flex-1 resize-none", internal && "border-status-amber bg-status-amber-bg/40")}
          data-testid="chat-input"
          disabled={disabled}
        />
        <Button type="submit" size="icon" aria-label={t("send")} disabled={sending || disabled || (!text.trim() && !attached.length)} data-testid="chat-send">
          {sending ? <Loader2 className="animate-spin" /> : <Send />}
        </Button>
      </form>
      {canInternal && (
        <label className="flex w-fit items-center gap-2 text-xs text-muted-foreground">
          <Checkbox checked={internal} onCheckedChange={(v) => setInternal(v === true)} data-testid="internal-toggle" />
          {t("internalToggle")}
        </label>
      )}

      <Dialog open={vaultOpen} onOpenChange={setVaultOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("vault.title")}</DialogTitle>
          </DialogHeader>
          {allDocs.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("vault.empty")}</p>
          ) : (
            <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto" data-testid="vault-picker">
              {allDocs.map((d) => (
                <li key={d.versionId}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-muted">
                    <Checkbox
                      checked={picked.has(d.versionId)}
                      onCheckedChange={(v) =>
                        setPicked((p) => {
                          const n = new Set(p);
                          if (v === true) n.add(d.versionId);
                          else n.delete(d.versionId);
                          return n;
                        })
                      }
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm">{d.fileName}</span>
                      <span className="text-xs text-muted-foreground">{td.has(d.type) ? td(d.type) : d.type}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                setAttached(allDocs.filter((d) => picked.has(d.versionId)));
                setVaultOpen(false);
              }}
              data-testid="vault-attach"
            >
              {t("vault.attach")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
});
