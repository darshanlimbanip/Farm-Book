"use server";

import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import { createAdvanceWithAccount } from "@/lib/actions/payroll";

export async function getAdvancesForWorker(
  workerId: string,
  startDate: string,
  endDate: string
) {
  await requireSession("payroll");
  const supabase = await createClient();
  const { data } = await supabase
    .from("advances")
    .select("*")
    .eq("worker_id", workerId)
    .gte("date", startDate)
    .lte("date", endDate)
    .order("date", { ascending: false });
  return data ?? [];
}

export async function createAdvance(data: {
  worker_id: string;
  date: string;
  amount: number;
  note?: string;
  account_id?: string;
  operation_id?: string;
}) {
  if (data.account_id) {
    return createAdvanceWithAccount({
      worker_id: data.worker_id,
      date: data.date,
      amount: data.amount,
      account_id: data.account_id,
      note: data.note,
      operation_id: data.operation_id ?? crypto.randomUUID(),
    });
  }

  // Legacy path without account (online still)
  const ctx = await requireSession("payroll");
  const supabase = await createClient();
  const { error } = await supabase.from("advances").insert({
    worker_id: data.worker_id,
    date: data.date,
    amount: data.amount,
    note: data.note || null,
  });
  if (error) return { error: error.message };
  void ctx;
  return { success: true };
}
