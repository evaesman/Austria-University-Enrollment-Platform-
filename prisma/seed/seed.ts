import { PrismaClient, type Prisma } from "@prisma/client";
import { hash } from "@node-rs/argon2";
import { seedRules } from "./rules";
import { seedDocuments } from "./documents";
import { seedPayments } from "./payments";
import { seedAnalytics } from "./analytics";
import { GUIDES } from "./guides";
import { universities, programs, programWindows, erasmusPartners, packages, configValues, CHECKED_AT } from "./catalogue";

const db = new PrismaClient();
export const DEMO_PASSWORD = "Demo1234!demo";

async function wipe() {
  // Order matters (FKs). Dev seed only.
  const tables = [
    "AuditLog", "AnalyticsEvent", "Notification", "AiStepLog", "HumanStepLog", "AiDraft", "Message", "Conversation",
    "Reminder", "Deadline", "DocumentCheck", "Document", "DocumentVersion", "FormDraft", "RequestMessage", "RequestTicket",
    "Referral", "Invoice", "Payment", "Order", "ChecklistItem", "CaseEvent", "Case", "Rule", "Booking", "AvailabilitySlot",
    "Shortlist", "QuizResult", "ErasmusPartner", "Program", "StudentProfile", "AgentProfile", "University", "Package",
    "Story", "GuideArticle", "FeatureFlag", "ConfigValue", "SavedView", "TelegramLinkCode", "PasswordResetToken",
    "VerificationToken", "Session", "Account", "User", "InvoiceSequence", "StoredFile",
  ];
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t}"`).join(", ")} CASCADE`);
}

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PROD_SEED !== "1") {
    throw new Error("Refusing to seed in production");
  }
  console.log("Seeding…");
  await wipe();
  const passwordHash = await hash(DEMO_PASSWORD);

  // ── Catalogue ──────────────────────────────────────────────
  const uni: Record<string, string> = {};
  for (const u of universities) uni[u.key] = (await db.university.create({ data: u })).id;

  const prog: Record<string, string> = {};
  for (const p of programs) {
    const row = await db.program.create({
      data: {
        universityId: uni[p.uni]!,
        name: p.name,
        degree: p.degree,
        language: p.language,
        field: p.field,
        germanRequired: p.de ?? null,
        englishRequired: p.en ?? null,
        tuitionNonEuEur: 726.72,
        applicationWindows: programWindows(p.uni),
        url: p.url,
        lastCheckedAt: CHECKED_AT,
      },
    });
    prog[p.key] = row.id;
  }

  const partner: Record<string, string> = {};
  for (const e of erasmusPartners) {
    const row = await db.erasmusPartner.create({
      data: {
        homeUniversityId: uni.univie!,
        hostUniversityName: e.host,
        country: e.country,
        places: e.places,
        languageRequirement: e.lang,
        url: e.url,
        hostDeadline: new Date(e.deadline),
      },
    });
    partner[e.country] = row.id;
  }

  const pkg: Record<string, string> = {};
  for (const p of packages) {
    const row = await db.package.create({
      data: { track: p.track, tier: p.tier, name: p.name, priceCents: p.priceCents, part1Percent: 50, features: [...p.features] },
    });
    pkg[`${p.track}-${p.tier}`] = row.id;
  }

  for (const c of configValues) {
    await db.configValue.create({
      data: {
        key: c.key,
        value: c.value as Prisma.InputJsonValue,
        note: c.note,
        sourceUrl: c.sourceUrl,
        verify: c.verify,
        validFrom: new Date("2026-01-01"),
        lastCheckedAt: CHECKED_AT,
      },
    });
  }

  for (const f of [
    { key: "chat.ai_autoreply", enabled: false, payload: { note: "Global override: when on, every case uses AI_AUTONOMOUS" } },
    { key: "ai.doc_check", enabled: true, payload: {} },
    { key: "telegram", enabled: true, payload: {} },
    { key: "analytics.cookies", enabled: true, payload: { note: "Show the analytics opt-in in the cookie banner" } },
    { key: "ai.program_ranking", enabled: true, payload: { note: "AI orders the quiz's program matches and explains each in one sentence" } },
  ]) {
    await db.featureFlag.create({ data: f });
  }
  await db.invoiceSequence.create({ data: { id: "invoice", next: 1 } });

  // ── Staff ──────────────────────────────────────────────────
  const mk = (email: string, name: string, role: Prisma.UserCreateInput["role"], locale: Prisma.UserCreateInput["locale"] = "en") =>
    db.user.create({ data: { email, name, role, locale, passwordHash, emailVerified: new Date() } });

  const admin = await mk("admin@demo.local", "Admin Demo", "ADMIN");
  const rulesOwner = await mk("rules@demo.local", "Rita Rules", "RULES_OWNER", "de");
  const senior = await mk("senior@demo.local", "Sophie Gruber", "SENIOR_AGENT", "de");
  const anna = await mk("agent.anna@demo.local", "Anna Weber", "AGENT", "ru");
  const max = await mk("agent.max@demo.local", "Max Hofer", "AGENT", "en");
  const hours = { days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00", tz: "Europe/Vienna" };
  await db.agentProfile.createMany({
    data: [
      { userId: anna.id, languages: ["ru", "uk", "de", "en"], workingHours: hours, typicalReplyMins: 180, bio: "Degree admissions, Russia & Ukraine" },
      { userId: max.id, languages: ["de", "en", "ru"], workingHours: hours, typicalReplyMins: 240, bio: "Master's admissions and Erasmus" },
      { userId: senior.id, languages: ["de", "en", "uk"], workingHours: hours, typicalReplyMins: 120, bio: "Senior agent, exceptions" },
    ],
  });

  // ── Students & cases ──────────────────────────────────────
  type StudentSeed = {
    email: string; name: string; locale: Prisma.UserCreateInput["locale"]; profile: Omit<Prisma.StudentProfileCreateWithoutUserInput, "homeUniversity"> & { homeUniversityKey?: string };
    track: "A" | "B"; pkg: string; stage: Prisma.CaseCreateInput["stage"]; programKey?: string; partnerCountry?: string; semester: string; agentId: string;
  };
  const students: StudentSeed[] = [
    {
      email: "ivan.ru.bachelor@demo.local", name: "Ivan Petrov", locale: "ru", track: "A", pkg: "A-GUIDED", stage: "DOCUMENTS",
      programKey: "univie-ba-cs", semester: "2027S", agentId: anna.id,
      profile: { citizenship: "RU", dateOfBirth: new Date("2008-04-12"), currentCountry: "RU", educationLevel: "SCHOOL_11Y", yearsOfUniversityStudy: 0, germanLevel: "A2", englishLevel: "B1", budgetMonthlyEur: 1200, passportName: "PETROV IVAN", onboardingCompletedAt: new Date() },
    },
    {
      email: "olga.ru.master@demo.local", name: "Olga Ivanova-Petrova", locale: "ru", track: "A", pkg: "A-FULL", stage: "APPLIED",
      programKey: "tuwien-ma-ds", semester: "2027S", agentId: max.id,
      profile: { citizenship: "RU", dateOfBirth: new Date("1999-09-03"), currentCountry: "RU", educationLevel: "BACHELOR", yearsOfUniversityStudy: 4, germanLevel: "A1", englishLevel: "C1", budgetMonthlyEur: 1500, passportName: "IVANOVA-PETROVA OLGA", onboardingCompletedAt: new Date() },
    },
    {
      email: "oksana.ua.displaced@demo.local", name: "Oksana Shevchenko", locale: "uk", track: "A", pkg: "A-STARTER", stage: "DOCUMENTS",
      programKey: "univie-ba-psych", semester: "2027S", agentId: anna.id,
      profile: { citizenship: "UA", protectionStatus: "UA_DISPLACED_BLUE_CARD", dateOfBirth: new Date("2007-11-20"), currentCountry: "AT", educationLevel: "SCHOOL_11Y", yearsOfUniversityStudy: 0, germanLevel: "B1", englishLevel: "B2", budgetMonthlyEur: 800, passportName: "SHEVCHENKO OKSANA", onboardingCompletedAt: new Date() },
    },
    {
      email: "lena.erasmus@demo.local", name: "Lena Kovalenko", locale: "de", track: "B", pkg: "B-GUIDED", stage: "DOCUMENTS",
      partnerCountry: "FI", semester: "2027W", agentId: max.id,
      profile: { citizenship: "UA", dateOfBirth: new Date("2003-02-14"), currentCountry: "AT", educationLevel: "SCHOOL_11Y", yearsOfUniversityStudy: 2, germanLevel: "C1", englishLevel: "C1", budgetMonthlyEur: 1100, homeUniversityKey: "univie", programAtHome: "BA Psychologie", ectsCompleted: 96, passportName: "KOVALENKO OLENA", onboardingCompletedAt: new Date() },
    },
  ];

  const seeded: { email: string; userId: string; caseId: string }[] = [];
  for (const s of students) {
    const { homeUniversityKey, ...profile } = s.profile;
    const u = await db.user.create({
      data: {
        email: s.email, name: s.name, role: "STUDENT", locale: s.locale, passwordHash, emailVerified: new Date(),
        profile: { create: { ...profile, homeUniversityId: homeUniversityKey ? uni[homeUniversityKey] : undefined } },
      },
    });
    const c = await db.case.create({
      data: {
        studentId: u.id, track: s.track, packageId: pkg[s.pkg], stage: s.stage, targetSemester: s.semester,
        targetProgramId: s.programKey ? prog[s.programKey] : undefined,
        targetErasmusPartnerId: s.partnerCountry ? partner[s.partnerCountry] : undefined,
        assignedAgentId: s.agentId, bufferDays: 14,
        conversation: { create: {} },
        timeline: { create: [{ kind: "CASE_CREATED", payload: {} }, ...(s.stage !== "DOCUMENTS" ? [{ kind: "STAGE_CHANGED", payload: { from: "DOCUMENTS", to: s.stage } }] : [])] },
      },
    });
    seeded.push({ email: s.email, userId: u.id, caseId: c.id });
  }

  // ── Agent availability: next 21 days, weekdays, 4 slots/day (Vienna time) ──
  const slotTimes = [9, 11, 14, 16];
  const today = new Date();
  for (const agent of [anna, max]) {
    for (let d = 1; d <= 21; d++) {
      const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + d));
      const dow = day.getUTCDay();
      if (dow === 0 || dow === 6) continue;
      for (const h of slotTimes) {
        // Vienna is UTC+1 in winter / UTC+2 in summer; compute the offset for that date.
        const startsAt = viennaToUtc(day, agent === anna ? h : h + 1);
        await db.availabilitySlot.create({ data: { agentId: agent.id, startsAt, endsAt: new Date(startsAt.getTime() + 15 * 60_000) } });
      }
    }
  }

  const ctx: SeedCtx = { db, uni, prog, partner, pkg, staff: { admin, rulesOwner, senior, anna, max }, students: seeded, passwordHash };
  await seedRules(ctx);
  await seedDocuments(ctx);
  await seedPayments(ctx);
  const sample = await seedAnalytics(ctx);
  console.log("[DEV SAMPLE] analytics history: %d events, %d AI steps, %d human steps", sample.events, sample.aiSteps, sample.humanSteps);

  // Guides (P7): six outlines × 4 languages, all drafts until a rules owner verifies them.
  for (const g of GUIDES) {
    for (const [locale, c] of Object.entries(g.t)) {
      await db.guideArticle.create({
        data: { slug: g.slug, locale: locale as Prisma.GuideArticleCreateInput["locale"], title: c.title, summary: c.summary, body: c.body, track: g.track, citizenship: g.citizenship, sourceUrls: g.sources, isDraft: true, lastCheckedAt: CHECKED_AT },
      });
    }
  }
  // Stories (P6): never fake testimonials. One visibly labelled sample, dev seed only.
  await db.story.create({
    data: {
      authorUserId: seeded.find((x) => x.email === "olga.ru.master@demo.local")!.userId,
      locale: "en",
      body: "[DEV SAMPLE] This is placeholder text to test the stories page layout. It is not a real student's story.",
      consentGiven: true,
      status: "APPROVED",
      isDevSample: true,
    },
  });

  console.log("\nSeed complete. Logins (password for all: %s)\n", DEMO_PASSWORD);
  console.table([
    { role: "ADMIN", email: admin.email },
    { role: "RULES_OWNER", email: rulesOwner.email },
    { role: "SENIOR_AGENT", email: senior.email },
    { role: "AGENT", email: anna.email },
    { role: "AGENT", email: max.email },
    ...seeded.map((s) => ({ role: "STUDENT", email: s.email })),
  ]);
}

export type SeedCtx = {
  db: PrismaClient;
  uni: Record<string, string>;
  prog: Record<string, string>;
  partner: Record<string, string>;
  pkg: Record<string, string>;
  staff: Record<"admin" | "rulesOwner" | "senior" | "anna" | "max", { id: string; email: string; name: string }>;
  students: { email: string; userId: string; caseId: string }[];
  passwordHash: string;
};

function viennaToUtc(dayUtcMidnight: Date, hour: number): Date {
  const guess = new Date(dayUtcMidnight.getTime() + hour * 3600_000);
  const viennaHour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", hour: "2-digit", hourCycle: "h23" }).format(guess),
  );
  return new Date(guess.getTime() - (viennaHour - hour) * 3600_000);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
