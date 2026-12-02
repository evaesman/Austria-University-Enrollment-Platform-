import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/states";
import { ProfileForm } from "@/components/profile/profile-form";
import { AccountSettings } from "@/components/profile/account-settings";
import { TelegramSettings } from "@/components/profile/telegram-settings";
import { telegramStatus } from "@/server/telegram/service";
import { DataSettings } from "@/components/profile/data-settings";
import { DELETION_GRACE_DAYS } from "@/server/account/data";
import { getCurrentUser } from "@/lib/session";
import { getStudentCase } from "@/server/cases/student-case";
import { db } from "@/lib/db";
import { semesterLabel, upcomingSemesters } from "@/lib/semester";
import { tr } from "@/lib/utils";
import type { ProfileInput } from "@/lib/schemas/profile";

export default async function ProfilePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ onboarding?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  const c = await getStudentCase(user.id);
  if (!c) redirect(`/${locale}/app`);
  const t = await getTranslations("profile");
  const profile = await db.studentProfile.findUnique({ where: { userId: user.id } });
  const onboarding = !profile?.onboardingCompletedAt || sp.onboarding === "1";
  const account = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { deletionRequestedAt: true } });
  const deletionDate = account.deletionRequestedAt ? new Date(account.deletionRequestedAt.getTime() + DELETION_GRACE_DAYS * 86_400_000).toISOString() : null;

  const [programs, partners, universities, telegram] = await Promise.all([
    db.program.findMany({ include: { university: true }, orderBy: [{ university: { name: "asc" } }, { degree: "asc" }] }),
    db.erasmusPartner.findMany({ where: profile?.homeUniversityId ? { homeUniversityId: profile.homeUniversityId } : {}, orderBy: { hostUniversityName: "asc" } }),
    db.university.findMany({ orderBy: { name: "asc" } }),
    telegramStatus(user.id),
  ]);
  const telegramEnabled = telegram.available;
  const semesters = Array.from(new Set([c.targetSemester, ...upcomingSemesters(new Date(), 4, c.track)])).sort();

  const defaults: Partial<ProfileInput> = {
    citizenship: profile?.citizenship ?? undefined,
    dateOfBirth: profile?.dateOfBirth?.toISOString().slice(0, 10),
    passportName: profile?.passportName ?? undefined,
    protectionStatus: profile?.protectionStatus ?? "NONE",
    currentCountry: (profile?.currentCountry as ProfileInput["currentCountry"]) ?? undefined,
    educationLevel: profile?.educationLevel ?? undefined,
    yearsOfUniversityStudy: profile?.yearsOfUniversityStudy ?? 0,
    germanLevel: (profile?.germanLevel as ProfileInput["germanLevel"]) ?? "NONE",
    englishLevel: (profile?.englishLevel as ProfileInput["englishLevel"]) ?? "NONE",
    budgetMonthlyEur: profile?.budgetMonthlyEur ?? undefined,
    homeUniversityId: profile?.homeUniversityId ?? null,
    programAtHome: profile?.programAtHome ?? null,
    ectsCompleted: profile?.ectsCompleted ?? undefined,
    preferredChannel: profile?.preferredChannel ?? "EMAIL",
    targetProgramId: c.targetProgramId ?? null,
    targetErasmusPartnerId: c.targetErasmusPartnerId ?? null,
    targetSemester: c.targetSemester,
  };

  return (
    <>
      <PageHeader title={onboarding ? t("wizardTitle") : t("title")} description={onboarding ? t("wizardSubtitle") : t("subtitle")} />
      <div className="flex flex-col gap-6">
        <ProfileForm
          mode={onboarding ? "wizard" : "edit"}
          track={c.track}
          defaults={defaults}
          telegramEnabled={telegramEnabled}
          programs={programs.map((p) => ({ id: p.id, group: `${p.university.name} (${p.university.city})`, label: `${tr(p.name, locale)} · ${p.language === "DE_EN" ? "DE/EN" : p.language}` }))}
          partners={partners.map((p) => ({ id: p.id, label: `${p.hostUniversityName} (${p.country})` }))}
          universities={universities.map((u) => ({ id: u.id, label: u.name }))}
          semesters={semesters.map((s) => ({ id: s, label: semesterLabel(s, locale) }))}
        />
        {!onboarding && <AccountSettings extra={<>{telegram.available && <TelegramSettings connected={telegram.connected} />}<DataSettings deletionDate={deletionDate} /></>} />}
      </div>
    </>
  );
}
