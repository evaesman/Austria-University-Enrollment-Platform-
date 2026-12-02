"use server";
import { z } from "zod";
import { RequestStatus, RequestType } from "@prisma/client";
import { requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { createRequest, MAX_REQUEST_LENGTH, replyToRequest } from "./service";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function fail(e: unknown): { ok: false; error: string } {
  const m = (e as Error).message ?? "";
  if (/Not allowed|Forbidden/.test(m)) return { ok: false, error: "forbidden" };
  if (/Slot taken|No slot/.test(m)) return { ok: false, error: "slot" };
  if (/Empty/.test(m)) return { ok: false, error: "empty" };
  console.error("[requests]", e);
  return { ok: false, error: "failed" };
}

const createSchema = z.object({
  type: z.nativeEnum(RequestType),
  body: z.string().max(MAX_REQUEST_LENGTH),
  attachments: z.array(z.string()).max(10).default([]),
  slotId: z.string().nullish(),
  locale: z.enum(["ru", "uk", "en", "de"]).optional(),
});

export async function createRequestAction(raw: unknown): Promise<Result<{ id: string }>> {
  try {
    const user = await requireUser(["STUDENT"]);
    if (!rateLimit(`request:${user.id}`, 10, 60_000).ok) return { ok: false, error: "rateLimited" };
    const t = await createRequest(user, createSchema.parse(raw));
    return { ok: true, id: t.id };
  } catch (e) {
    return fail(e);
  }
}

const replySchema = z.object({
  requestId: z.string(),
  body: z.string().max(MAX_REQUEST_LENGTH),
  attachments: z.array(z.string()).max(10).default([]),
  status: z.nativeEnum(RequestStatus).nullish(),
});

export async function replyRequestAction(raw: unknown): Promise<Result> {
  try {
    const user = await requireUser();
    const input = replySchema.parse(raw);
    await replyToRequest(user, input.requestId, { ...input, status: user.role === "STUDENT" ? null : input.status });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
