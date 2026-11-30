import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getSessionContext } from "@/lib/auth/session";
import { getAllSettlements } from "@/lib/actions/settlement";
import { TopBar } from "@/components/shared/TopBar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";

export default async function PayrollPage() {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  const t = await getTranslations("payroll");
  const tNav = await getTranslations("nav");
  const locale = await getLocale();
  const now = new Date();
  const summaries = await getAllSettlements(
    now.getFullYear(),
    now.getMonth() + 1
  );

  return (
    <>
      <TopBar title={tNav("payroll")} />
      <div className="px-4 py-4 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <Link href="/attendance">
            <Button variant="outline" className="w-full h-14">
              {t("attendance")}
            </Button>
          </Link>
          <Link href="/settlement">
            <Button variant="outline" className="w-full h-14">
              {t("statements")}
            </Button>
          </Link>
        </div>
        <h2 className="font-bold pt-2">{t("dues")}</h2>
        {summaries.map((s) => (
          <Link
            key={s.workerId}
            href={`/workers/${s.workerId}`}
          >
            <Card className="mb-2">
              <CardContent className="flex justify-between p-4">
                <div>
                  <p className="font-bold">{s.workerName}</p>
                  <p className="text-sm text-muted">
                    {s.daysWorked} {t("days")}
                  </p>
                </div>
                <p className="text-xl font-bold text-secondary">
                  {formatCurrency(s.balanceDue, locale)}
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
