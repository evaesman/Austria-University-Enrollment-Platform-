/** Inline preview through the permission-checked view route (redirects to a 5-minute signed URL). */
export function DocumentPreview({ versionId, mimeType, title }: { versionId: string; mimeType: string; title: string }) {
  const src = `/api/documents/${versionId}/view`;
  if (mimeType === "application/pdf") {
    return <iframe src={src} title={title} className="h-[60vh] min-h-80 w-full lg:h-[70vh] rounded-md border bg-muted" />;
  }
  if (mimeType === "image/heic") {
    return null; // browsers can't show HEIC; the page offers a download link instead
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={title} className="max-h-[70vh] w-full rounded-md border bg-muted object-contain" />;
}
