import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadBucketCommand, CreateBucketCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/** Signed URLs expire after 5 minutes (spec 13). */
export const SIGNED_URL_TTL_SECONDS = 300;

export interface StorageProvider {
  name: string;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  /** Short-lived URL for viewing/downloading a private object. */
  signedUrl(key: string, opts: { fileName: string; contentType: string; download?: boolean }): Promise<string>;
}

class S3StorageProvider implements StorageProvider {
  name = "s3";
  private client: S3Client;
  private bucket = process.env.S3_BUCKET || "enroll-documents";
  private ensured = false;
  constructor() {
    this.client = new S3Client({
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION || "eu-central-1",
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID || "", secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "" },
    });
  }
  private async ensureBucket() {
    if (this.ensured) return;
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      } catch (e) {
        // Another request (or a storage restart) created it meanwhile.
        const name = (e as { name?: string }).name;
        if (name !== "BucketAlreadyOwnedByYou" && name !== "BucketAlreadyExists") throw e;
      }
    }
    this.ensured = true;
  }
  async put(key: string, body: Buffer, contentType: string) {
    await this.ensureBucket();
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        // Server-side encryption. Set S3_SSE="" for local MinIO without a KMS (see .env.example).
        ...(process.env.S3_SSE ? { ServerSideEncryption: process.env.S3_SSE as "AES256" } : {}),
      }),
    );
  }
  async get(key: string) {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return Buffer.from(await res.Body!.transformToByteArray());
  }
  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
  async signedUrl(key: string, opts: { fileName: string; contentType: string; download?: boolean }) {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentType: opts.contentType,
        ResponseContentDisposition: `${opts.download ? "attachment" : "inline"}; filename="${encodeURIComponent(opts.fileName)}"`,
      }),
      { expiresIn: SIGNED_URL_TTL_SECONDS },
    );
  }
}

/** Local fallback: files under ./.data/storage, served by /api/files with an HMAC-signed, expiring token. */
class LocalStorageProvider implements StorageProvider {
  name = "local";
  private root = path.resolve(process.env.LOCAL_STORAGE_DIR || ".data/storage");
  private file(key: string) {
    const p = path.resolve(this.root, key);
    if (!p.startsWith(this.root + path.sep)) throw new Error("Bad key");
    return p;
  }
  async put(key: string, body: Buffer) {
    const p = this.file(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, body, { mode: 0o600 });
  }
  async get(key: string) {
    return fs.readFile(this.file(key));
  }
  async delete(key: string) {
    await fs.rm(this.file(key), { force: true });
  }
  async signedUrl(key: string, opts: { fileName: string; contentType: string; download?: boolean }) {
    const exp = Math.floor(Date.now() / 1000) + SIGNED_URL_TTL_SECONDS;
    const payload = Buffer.from(JSON.stringify({ k: key, n: opts.fileName, t: opts.contentType, d: !!opts.download, exp })).toString("base64url");
    return `/api/files/${payload}.${signToken(payload)}`;
  }
}

export function signToken(payload: string) {
  return crypto.createHmac("sha256", process.env.AUTH_SECRET || "dev").update(payload).digest("base64url");
}

export function verifyToken(token: string): { k: string; n: string; t: string; d: boolean; exp: number } | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = signToken(payload);
  if (expected.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  const data = JSON.parse(Buffer.from(payload, "base64url").toString());
  if (data.exp < Math.floor(Date.now() / 1000)) return null;
  return data;
}

let provider: StorageProvider | null = null;
export function getStorage(): StorageProvider {
  if (!provider) provider = process.env.S3_ENDPOINT ? new S3StorageProvider() : new LocalStorageProvider();
  return provider;
}
