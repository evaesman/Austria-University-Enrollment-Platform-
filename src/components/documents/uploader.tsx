"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Camera, FileUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { UPLOAD_TARGET_EVENT, type UploadTarget } from "./upload-target-button";

const MAX = 20 * 1024 * 1024;
const ACCEPT = "application/pdf,image/jpeg,image/png,image/heic,.heic";

export function Uploader({
  types,
  defaultType,
  itemId,
  fixedType,
  caseId,
  onUploaded,
}: {
  types: string[];
  defaultType?: string;
  itemId?: string | null;
  /** Replace-version mode: no type picker. */
  fixedType?: string;
  /** Staff uploading on behalf of a student. */
  caseId?: string;
  onUploaded?: (documentId: string) => void;
}) {
  const t = useTranslations("documents");
  const router = useRouter();
  const [type, setType] = React.useState(fixedType ?? defaultType ?? "");
  const [targetItem, setTargetItem] = React.useState<string | null>(itemId ?? null);
  const [progress, setProgress] = React.useState<number | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const cameraRef = React.useRef<HTMLInputElement>(null);
  const typeId = React.useId();
  const rootRef = React.useRef<HTMLDivElement>(null);
  // Arriving from a checklist link, or a "still needed" card was clicked: preselect and bring the box into view.
  React.useEffect(() => {
    if (itemId && !fixedType) rootRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [itemId, fixedType]);
  React.useEffect(() => {
    if (fixedType) return;
    const onTarget = (e: Event) => {
      const { type: ty, itemId: it } = (e as CustomEvent<UploadTarget>).detail;
      setType(ty);
      setTargetItem(it);
      rootRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      rootRef.current?.querySelector<HTMLSelectElement>("select")?.focus({ preventScroll: true });
    };
    window.addEventListener(UPLOAD_TARGET_EVENT, onTarget);
    return () => window.removeEventListener(UPLOAD_TARGET_EVENT, onTarget);
  }, [fixedType]);

  function upload(file: File) {
    if (!type) return toast.error(t("upload.pickType"));
    if (file.size > MAX) return toast.error(t("errors.tooLarge"));
    const body = new FormData();
    body.append("file", file);
    body.append("type", type);
    if (targetItem) body.append("itemId", targetItem);
    if (caseId) body.append("caseId", caseId);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/documents/upload");
    xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      setProgress(null);
      let res: { ok: boolean; error?: string; documentId?: string } = { ok: false, error: "unknown" };
      try {
        res = JSON.parse(xhr.responseText);
      } catch {}
      if (res.ok && res.documentId) {
        toast.success(t("upload.done"));
        onUploaded?.(res.documentId);
        router.refresh();
      } else {
        const key = `errors.${res.error}`;
        toast.error(t.has(key) ? t(key) : t("errors.unknown"));
      }
    };
    xhr.onerror = () => {
      setProgress(null);
      toast.error(t("errors.network"));
    };
    setProgress(0);
    xhr.send(body);
  }

  function onFiles(files: FileList | null) {
    const f = files?.[0];
    if (f) upload(f);
    if (fileRef.current) fileRef.current.value = "";
    if (cameraRef.current) cameraRef.current.value = "";
  }

  const busy = progress !== null;
  return (
    <div ref={rootRef} className="flex flex-col gap-4" data-testid="uploader">
      {!fixedType && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={typeId}>{t("upload.type")}</Label>
          <NativeSelect
            id={typeId}
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setTargetItem(null);
            }}
            data-testid="upload-type"
          >
            <option value="" disabled>{t("upload.pickType")}</option>
            {types.map((ty) => (
              <option key={ty} value={ty}>{t(`types.${ty}`)}</option>
            ))}
          </NativeSelect>
        </div>
      )}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!busy) onFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-6 text-center transition-colors",
          dragging ? "border-primary bg-primary/5" : "border-border",
        )}
      >
        {busy ? (
          <div className="flex w-full max-w-xs flex-col items-center gap-2" aria-live="polite">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
            <p className="text-sm">{t("upload.uploading", { pct: progress })}</p>
            <Progress value={progress} label={t("upload.uploading", { pct: progress })} />
          </div>
        ) : (
          <>
            <FileUp className="size-8 text-muted-foreground" aria-hidden />
            <p className="text-sm font-medium">{t("upload.drop")}</p>
            <p className="text-xs text-muted-foreground">{t("upload.limits")}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button type="button" onClick={() => fileRef.current?.click()} data-testid="upload-choose">
                <FileUp />{t("upload.choose")}
              </Button>
              <Button type="button" variant="outline" className="sm:hidden" onClick={() => cameraRef.current?.click()}>
                <Camera />{t("upload.camera")}
              </Button>
            </div>
          </>
        )}
        <input ref={fileRef} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label={t("upload.choose")} onChange={(e) => onFiles(e.target.files)} data-testid="upload-input" />
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label={t("upload.camera")} onChange={(e) => onFiles(e.target.files)} />
      </div>
    </div>
  );
}
