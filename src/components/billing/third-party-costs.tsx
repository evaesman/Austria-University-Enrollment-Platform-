import { getFormatter, getTranslations } from "next-intl/server";
import { ExternalLink } from "lucide-react";
import type { ThirdPartyCost } from "@/server/payments/service";

/** Informational table: paid directly to the institution, never charged or marked up by us. */
export async function ThirdPartyCosts({ costs }: { costs: ThirdPartyCost[] }) {
  const t = await getTranslations("billing.thirdParty");
  const format = await getFormatter();
  return (
    <div className="flex flex-col gap-3" data-testid="third-party-costs">
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">{t("what")}</th>
              <th className="py-2 pr-3 font-medium">{t("amount")}</th>
              <th className="py-2 font-medium">{t("source")}</th>
            </tr>
          </thead>
          <tbody>
            {costs.map((c) => (
              <tr key={c.key} className="border-b last:border-0">
                <td className="py-2 pr-3">{t(`items.${c.key}`)}</td>
                <td className="py-2 pr-3 whitespace-nowrap">
                  {c.amountEur != null ? `${format.number(c.amountEur, { style: "currency", currency: "EUR" })} ${t(`per.${c.per}`)}` : t("varies")}
                </td>
                <td className="py-2">
                  <a href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                    {new URL(c.url).hostname.replace(/^www\./, "")}
                    <ExternalLink className="size-3" aria-hidden />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{t("note")}</p>
    </div>
  );
}
