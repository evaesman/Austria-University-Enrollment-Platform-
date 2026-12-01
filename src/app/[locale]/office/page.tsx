import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { homeFor } from "@/lib/permissions";

export default async function OfficeIndex({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const user = await getCurrentUser();
  redirect(`/${locale}${user ? homeFor(user.role) : "/sign-in"}`);
}
