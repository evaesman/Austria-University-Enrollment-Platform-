/** Upload limits and file-type sniffing (we never trust the browser's Content-Type). */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const ALLOWED_MIME = ["application/pdf", "image/jpeg", "image/png", "image/heic"] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];

export function sniffMime(buf: Buffer): AllowedMime | null {
  if (buf.length < 12) return null;
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  // ISO-BMFF: "....ftyp" + heic/heix/mif1/heim/heis
  if (buf.subarray(4, 8).toString("latin1") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("latin1");
    if (["heic", "heix", "heim", "heis", "mif1", "msf1"].includes(brand)) return "image/heic";
  }
  return null;
}

export const EXT: Record<AllowedMime, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic" };

/**
 * Malware scan hook. TODO(mvp): wire a real scanner (e.g. ClamAV sidecar) before production.
 * Returning { clean: false } rejects the upload.
 */
export async function scanFile(_buf: Buffer): Promise<{ clean: boolean; engine: string }> {
  return { clean: true, engine: "none" };
}

/** Keep file names printable and short; the storage key never uses them. */
export function safeFileName(name: string): string {
  const cleaned = name.normalize("NFC").replace(/[\\/\u0000-\u001f"<>|:*?]/g, "_").trim();
  return (cleaned || "document").slice(0, 120);
}
