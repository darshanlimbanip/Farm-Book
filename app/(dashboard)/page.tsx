import { Suspense } from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { TopBar } from "@/components/shared/TopBar";
import { BigNumberStat } from "@/components/shared/BigNumberStat";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireSession } from "@/lib/auth/session";
import { getMonthExpenseTotal } from "@/lib/actions/expenses";
import { getMonthIncomeTotal } from "@/lib/actions/income";
import {
  getAllSettlements,
  getWagesOutstandingTotal,
} from "@/lib/actions/settlement";
import { getAttendanceForDate } from "@/lib/actions/attendance";
import { getWorkers } from "@/lib/actions/workers";
import { getLastFertiliser } from "@/lib/actions/fertiliser";
import { formatCurrency, toISODate, formatDate } from "@/lib/utils";
import { CalendarCheck, Plus, FlaskConical } from "lucide-react";

function isNextRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

async function HomeContent() {
  // Resolve membership first — missing migrations used to 500 here via requireSession throw
  await requireSession("dashboard");

  const t = await getTranslations("home");
  const locale = await getLocale();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const today = toISODate(now);

  // Isolate failures so one missing table (e.g. fertiliser) cannot 500 the home page
  const settled = await Promise.allSettled([
    getMonthExpenseTotal(year, month),
    getMonthIncomeTotal(year, month),
    getAllSettlements(year, month),
    getWagesOutstandingTotal(),
    getWorkers(false),
    getAttendanceForDate(today),
    getLastFertiliser(),
  ]);

  const value = <T,>(i: number, fallback: T): T => {
    const r = settled[i];
    if (r.status === "fulfilled") return r.value as T;
    if (isNextRedirect(r.reason)) throw r.reason;
    console.error("[home]", r.reason);
    return fallback;
  };

  const expenses = value(0, 0);
  const income = value(1, 0);
  const settlements = value(
    2,
    [] as Awaited<ReturnType<typeof getAllSettlements>>
  );
  const wagesOutstanding = value(3, 0);
  const workers = value(4, [] as Awaited<ReturnType<typeof getWorkers>>);
  const attendance = value(
    5,
    [] as Awaited<ReturnType<typeof getAttendanceForDate>>
  );
  const lastFert = value(
    6,
    null as Awaited<ReturnType<typeof getLastFertiliser>>
  );

  const net = income - expenses;
  const marked = attendance.length;
  const expected = workers.length;
  const pendingWorkers = settlements.filter((s) => s.balanceDue > 0);

  return (
    <div className="px-4 py-6 space-y-6">
      <p className="text-sm text-muted">
        {t("asOf")} {formatDate(today, locale)} · {String(month).padStart(2, "0")}-
        {year}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-4">
            <BigNumberStat
              label={t("todayAttendance")}
              value={`${marked}/${expected}`}
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <BigNumberStat
              label={t("monthExpenses")}
              value={formatCurrency(expenses, locale)}
              variant="danger"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <BigNumberStat
              label={t("monthIncome")}
              value={formatCurrency(income, locale)}
              variant="success"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <BigNumberStat
              label={t("netBalance")}
              value={formatCurrency(net, locale)}
              variant={net >= 0 ? "success" : "danger"}
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <BigNumberStat
              label={t("wagesOutstanding")}
              value={formatCurrency(wagesOutstanding, locale)}
              variant="accent"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <BigNumberStat
              label={t("lastFertiliser")}
              value={
                lastFert
                  ? formatDate(lastFert.applied_on, locale)
                  : t("noFertiliser")
              }
            />
            {lastFert?.farms?.name && (
              <p className="text-sm text-muted mt-1">{lastFert.farms.name}</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Link href="/attendance">
          <Button variant="outline" className="w-full h-14 justify-start gap-2">
            <CalendarCheck className="h-5 w-5 text-primary" />
            {t("markAttendance")}
          </Button>
        </Link>
        <Link href="/accounts">
          <Button variant="outline" className="w-full h-14 justify-start gap-2">
            <Plus className="h-5 w-5 text-primary" />
            {t("addMoney")}
          </Button>
        </Link>
        <Link href="/fertiliser">
          <Button variant="outline" className="w-full h-14 justify-start gap-2">
            <FlaskConical className="h-5 w-5 text-primary" />
            {t("addFertiliser")}
          </Button>
        </Link>
        <Link href="/payroll">
          <Button variant="outline" className="w-full h-14 justify-start gap-2">
            {t("pendingDues")}
          </Button>
        </Link>
      </div>

      {pendingWorkers.length > 0 && (
        <div>
          <h2 className="text-sm font-medium text-muted mb-2">
            {t("pendingDues")}
          </h2>
          {pendingWorkers.slice(0, 5).map((w) => (
            <Link key={w.workerId} href={`/workers/${w.workerId}`}>
              <Card className="mb-2">
                <CardContent className="flex justify-between p-4">
                  <span className="font-medium">{w.workerName}</span>
                  <span className="font-bold text-secondary">
                    {formatCurrency(w.balanceDue, locale)}
                  </span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default async function HomePage() {
  const t = await getTranslations("home");
  return (
    <>
      <TopBar title={t("title")} />
      <Suspense
        fallback={
          <div className="px-4 py-6 space-y-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        }
      >
        <HomeContent />
      </Suspense>
    </>
  );
}
