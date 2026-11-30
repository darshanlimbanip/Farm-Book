"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import { getMonthRange } from "@/lib/utils";
import { computeDaysWorked } from "@/lib/settlement";

export async function createAdvanceWithAccount(data: {
  worker_id: string;
  date: string;
  amount: number;
  account_id: string;
  note?: string;
  operation_id: string;
}) {
  const ctx = await requireSession("payroll");
  if (data.amount <= 0) return { error: "Invalid amount" };
  const supabase = await createClient();

  const { data: worker } = await supabase
    .from("workers")
    .select("id")
    .eq("id", data.worker_id)
    .eq("owner_id", ctx.businessId)
    .single();
  if (!worker) return { error: "Worker not found" };

  // Idempotent
  const { data: existing } = await supabase
    .from("transactions")
    .select("id")
    .eq("owner_id", ctx.businessId)
    .eq("operation_id", data.operation_id)
    .maybeSingle();
  if (existing) return { success: true, duplicate: true };

  const { data: advance, error: advErr } = await supabase
    .from("advances")
    .insert({
      worker_id: data.worker_id,
      date: data.date,
      amount: data.amount,
      note: data.note || null,
    })
    .select()
    .single();
  if (advErr) return { error: advErr.message };

  const { data: txn, error: txErr } = await supabase
    .from("transactions")
    .insert({
      owner_id: ctx.businessId,
      date: data.date,
      type: "expense",
      amount: data.amount,
      account_id: data.account_id,
      note: data.note || "Worker advance",
      created_by: ctx.userId,
      operation_id: data.operation_id,
      worker_id: data.worker_id,
      payroll_kind: "advance",
      source_table: "advances",
      source_id: advance.id,
    })
    .select()
    .single();
  if (txErr) return { error: txErr.message };

  await supabase.from("worker_ledger_entries").insert({
    owner_id: ctx.businessId,
    worker_id: data.worker_id,
    date: data.date,
    kind: "advance",
    amount: -Number(data.amount),
    note: data.note || null,
    transaction_id: txn.id,
    operation_id: `${data.operation_id}-ledger`,
  });

  revalidatePath("/payroll");
  revalidatePath(`/workers/${data.worker_id}`);
  return { success: true };
}

export async function createPayout(data: {
  worker_id: string;
  date: string;
  amount: number;
  account_id: string;
  note?: string;
  operation_id: string;
  allow_overpay?: boolean;
}) {
  const ctx = await requireSession("payroll");
  if (data.amount <= 0) return { error: "Invalid amount" };
  const supabase = await createClient();

  const due = await getWorkerOutstanding(data.worker_id);
  if (!data.allow_overpay && data.amount > due + 0.001) {
    return { error: "Amount exceeds balance due — record as advance instead" };
  }

  const { data: existing } = await supabase
    .from("transactions")
    .select("id")
    .eq("owner_id", ctx.businessId)
    .eq("operation_id", data.operation_id)
    .maybeSingle();
  if (existing) return { success: true, duplicate: true };

  const { data: txn, error: txErr } = await supabase
    .from("transactions")
    .insert({
      owner_id: ctx.businessId,
      date: data.date,
      type: "expense",
      amount: data.amount,
      account_id: data.account_id,
      note: data.note || "Wage payout",
      created_by: ctx.userId,
      operation_id: data.operation_id,
      worker_id: data.worker_id,
      payroll_kind: "payout",
    })
    .select()
    .single();
  if (txErr) return { error: txErr.message };

  await supabase.from("worker_ledger_entries").insert({
    owner_id: ctx.businessId,
    worker_id: data.worker_id,
    date: data.date,
    kind: "payout",
    amount: -Number(data.amount),
    note: data.note || null,
    transaction_id: txn.id,
    operation_id: `${data.operation_id}-ledger`,
  });

  revalidatePath("/payroll");
  return { success: true, remaining: due - data.amount };
}

export async function getWorkerOutstanding(workerId: string): Promise<number> {
  const ctx = await requireSession("payroll");
  const supabase = await createClient();

  const { data: worker } = await supabase
    .from("workers")
    .select("*")
    .eq("id", workerId)
    .eq("owner_id", ctx.businessId)
    .single();
  if (!worker) return 0;

  const { data: ledger } = await supabase
    .from("worker_ledger_entries")
    .select("amount, kind")
    .eq("worker_id", workerId)
    .eq("owner_id", ctx.businessId);

  if (ledger && ledger.length > 0) {
    return ledger.reduce((s, e) => s + Number(e.amount), 0);
  }

  // Fallback legacy: opening + wages from attendance - advances
  const opening =
    (worker.opening_balance_direction === "worker_owes" ? -1 : 1) *
    Number(worker.opening_balance ?? 0);

  const { data: attendance } = await supabase
    .from("attendance")
    .select("*")
    .eq("worker_id", workerId);
  const days = computeDaysWorked(attendance ?? []);
  const wages = days * Number(worker.daily_wage);

  const { data: advances } = await supabase
    .from("advances")
    .select("amount")
    .eq("worker_id", workerId);
  const adv = (advances ?? []).reduce((s, a) => s + Number(a.amount), 0);

  const { data: payouts } = await supabase
    .from("transactions")
    .select("amount")
    .eq("worker_id", workerId)
    .eq("payroll_kind", "payout")
    .eq("owner_id", ctx.businessId);
  const pay = (payouts ?? []).reduce((s, p) => s + Number(p.amount), 0);

  return opening + wages - adv - pay;
}

export async function getWorkerStatement(
  workerId: string,
  year: number,
  month: number
) {
  const ctx = await requireSession("payroll");
  const { start, end } = getMonthRange(year, month);
  const supabase = await createClient();

  const outstandingBefore = await getOutstandingBefore(workerId, start);
  const { data: attendance } = await supabase
    .from("attendance")
    .select("*")
    .eq("worker_id", workerId)
    .gte("date", start)
    .lte("date", end);

  const { data: worker } = await supabase
    .from("workers")
    .select("*")
    .eq("id", workerId)
    .eq("owner_id", ctx.businessId)
    .single();

  const days = computeDaysWorked(attendance ?? []);
  const earnings = (attendance ?? []).reduce((sum, a) => {
    const rate = Number(a.wage_rate ?? worker?.daily_wage ?? 0);
    if (a.status === "present") return sum + rate;
    if (a.status === "half_day") return sum + rate * 0.5;
    return sum;
  }, 0);

  const { data: advances } = await supabase
    .from("advances")
    .select("*")
    .eq("worker_id", workerId)
    .gte("date", start)
    .lte("date", end);
  const advancesTotal = (advances ?? []).reduce(
    (s, a) => s + Number(a.amount),
    0
  );

  const { data: payouts } = await supabase
    .from("transactions")
    .select("*")
    .eq("worker_id", workerId)
    .eq("payroll_kind", "payout")
    .gte("date", start)
    .lte("date", end);
  const payoutsTotal = (payouts ?? []).reduce(
    (s, p) => s + Number(p.amount),
    0
  );

  const closing =
    outstandingBefore + earnings - advancesTotal - payoutsTotal;

  return {
    broughtForward: outstandingBefore,
    daysWorked: days,
    earnings,
    advancesTotal,
    payoutsTotal,
    closingDue: closing,
    advances: advances ?? [],
    payouts: payouts ?? [],
  };
}

async function getOutstandingBefore(workerId: string, beforeDate: string) {
  const ctx = await requireSession("payroll");
  const supabase = await createClient();
  const { data: worker } = await supabase
    .from("workers")
    .select("*")
    .eq("id", workerId)
    .single();
  if (!worker) return 0;

  const opening =
    (worker.opening_balance_direction === "worker_owes" ? -1 : 1) *
    Number(worker.opening_balance ?? 0);

  const { data: attendance } = await supabase
    .from("attendance")
    .select("*")
    .eq("worker_id", workerId)
    .lt("date", beforeDate);
  const earnings = (attendance ?? []).reduce((sum, a) => {
    const rate = Number(a.wage_rate ?? worker.daily_wage);
    if (a.status === "present") return sum + rate;
    if (a.status === "half_day") return sum + rate * 0.5;
    return sum;
  }, 0);

  const { data: advances } = await supabase
    .from("advances")
    .select("amount")
    .eq("worker_id", workerId)
    .lt("date", beforeDate);
  const adv = (advances ?? []).reduce((s, a) => s + Number(a.amount), 0);

  const { data: payouts } = await supabase
    .from("transactions")
    .select("amount")
    .eq("worker_id", workerId)
    .eq("payroll_kind", "payout")
    .lt("date", beforeDate);
  const pay = (payouts ?? []).reduce((s, p) => s + Number(p.amount), 0);

  return opening + earnings - adv - pay;
}
