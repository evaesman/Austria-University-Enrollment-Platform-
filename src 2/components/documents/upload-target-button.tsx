"use client";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

export const UPLOAD_TARGET_EVENT = "documents:upload-target";
export type UploadTarget = { type: string; itemId: string };

/** Points the upload box at a checklist item without a navigation. */
export function UploadTargetButton({ type, itemId, label }: UploadTarget & { label: string }) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={() => window.dispatchEvent(new CustomEvent<UploadTarget>(UPLOAD_TARGET_EVENT, { detail: { type, itemId } }))}
    >
      <Upload />
      {label}
    </Button>
  );
}
