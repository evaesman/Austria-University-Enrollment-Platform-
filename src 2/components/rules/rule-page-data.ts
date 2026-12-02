import { db } from "@/lib/db";

export async function rulePageData() {
  const [owners, cases] = await Promise.all([
    db.user.findMany({ where: { role: { in: ["RULES_OWNER", "ADMIN"] }, deletedAt: null }, select: { id: true, name: true } }),
    db.case.findMany({
      where: { deletedAt: null, stage: { not: "CLOSED" } },
      select: { id: true, track: true, student: { select: { name: true, profile: { select: { citizenship: true, protectionStatus: true, educationLevel: true } } } } },
      orderBy: { createdAt: "asc" },
      take: 50,
    }),
  ]);
  return {
    owners,
    sampleCases: cases.map((c) => ({
      id: c.id,
      track: c.track,
      label: `${c.student.name} · ${c.student.profile?.citizenship ?? "?"} · ${c.student.profile?.educationLevel ?? "?"}${c.student.profile?.protectionStatus === "UA_DISPLACED_BLUE_CARD" ? " · displaced" : ""}`,
    })),
  };
}
