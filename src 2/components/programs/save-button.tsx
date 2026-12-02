"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { saveToShortlistAction } from "@/server/shortlist/actions";

/**
 * "Save to shortlist". Visitors are sent to sign in with a callback that comes back with
 * `save=1`; the button then saves once, on its own, and drops `save` from the URL.
 */
export function SaveToShortlist({ programId, saved: initial, autoSave, returnPath }: { programId: string; saved: boolean; autoSave?: boolean; returnPath: string }) {
  const t = useTranslations("programs");
  const locale = useLocale();
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const ran = useRef(false);

  const save = () =>
    start(async () => {
      const r = await saveToShortlistAction({ programId });
      if (r.ok) {
        setSaved(true);
        setError(undefined);
        router.refresh();
      } else if (r.error === "signIn") {
        const back = `/${locale}${returnPath}${returnPath.includes("?") ? "&" : "?"}save=1`;
        router.push(`/sign-in?callbackUrl=${encodeURIComponent(back)}`);
      } else setError(r.error);
    });

  useEffect(() => {
    if (!autoSave || ran.current) return;
    ran.current = true;
    if (!initial) save();
    router.replace(returnPath, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSave]);

  return (
    <div className="flex flex-col gap-1">
      <Button type="button" variant={saved ? "secondary" : "default"} onClick={save} disabled={saved || pending} data-testid="save-shortlist" data-saved={saved ? "1" : "0"}>
        {saved ? <BookmarkCheck className="size-4" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
        {saved ? t("saved") : t("save")}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">{t(`errors.${error}`)}</p>}
    </div>
  );
}
