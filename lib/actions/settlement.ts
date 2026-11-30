"use server";

import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import { computeSettlement } from "@/lib/settlement";
import { getMonthRange } from "@/lib/utils";
import type { SettlementSummary } from "@/lib/types";
import { getWorkerStatement, getWorkerOutstanding } from "@/lib/actions/payroll";

export async function getSettlementForWorker(
  workerId: string,
  year: number,
  month: number
) {
  await requireSession("payroll");
  const statement = await getWorkerStatement(workerId, year, month);
  const supabase = await createClient();
  const { data: worker } = await supabase
    .from("workers")
    .select("*")
    .eq("id", workerId)
    .single();
  if (!worker) return null;

  return {
    worker,
    attendance: [],
    advances: statement.advances,
    daysWorked: statement.daysWorked,
    gross: statement.earnings,
    advancesTotal: statement.advancesTotal,
    balanceDue: statement.closingDue,
    broughtForward: statement.broughtForward,
    payoutsTotal: statement.payoutsTotal,
  };
}

export async function getAllSettlements(
  year: number,
  month: number
): Promise<SettlementSummary[]> {
  const ctx = await requireSession("payroll");
  const supabase = await createClient();
  const { start, end } = getMonthRange(year, month);

  const { data: workers } = await supabase
    .from("workers")
    .select("*")
    .eq("owner_id", ctx.businessId);

  if (!workers) return [];

  const summaries: SettlementSummary[] = [];
  for (const worker of workers) {
    const statement = await getWorkerStatement(worker.id, year, month);
    summaries.push({
      workerId: worker.id,
      workerName: worker.name,
      daysWorked: statement.daysWorked,
      gross: statement.earnings,
      advancesTotal: statement.advancesTotal,
      balanceDue: statement.closingDue,
    });
    void start;
    void end;
  }

  return summaries.sort((a, b) => b.balanceDue - a.balanceDue);
}

export async function getWagesOutstandingTotal(): Promise<number> {
  const ctx = await requireSession("dashboard");
  const supabase = await createClient();
  const { data: workers } = await supabase
    .from("workers")
    .select("id")
    .eq("owner_id", ctx.businessId)
    .eq("is_active", true);
  let total = 0;
  for (const w of workers ?? []) {
    total += await getWorkerOutstanding(w.id);
  }
  return total;
}
