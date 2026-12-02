import type { Prisma, Track } from "@prisma/client";
import { db } from "@/lib/db";
import { defaultTargetSemester } from "@/lib/semester";
import { getConfigNumber } from "@/server/config/values";

/** Create a case with its chat conversation. Rules are applied once the profile is complete (M2). */
export async function createCaseForStudent(
  studentId: string,
  track: Track,
  packageId: string | null,
  tx: Prisma.TransactionClient = db,
) {
  const bufferDays = await getConfigNumber("deadline.defaultBufferDays", 14);
  return tx.case.create({
    data: {
      studentId,
      track,
      packageId,
      targetSemester: defaultTargetSemester(new Date(), track),
      bufferDays,
      conversation: { create: {} },
    },
  });
}
