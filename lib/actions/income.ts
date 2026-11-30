"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import { getMonthRange } from "@/lib/utils";

export async function getIncome(year?: number, month?: number) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();

  let txQuery = supabase
    .from("transactions")
    .select("*, farms(name), financial_categories(name), accounts(name)")
    .eq("owner_id", ctx.businessId)
    .eq("type", "income")
    .order("date", { ascending: false });

  if (year && month) {
    const { start, end } = getMonthRange(year, month);
    txQuery = txQuery.gte("date", start).lte("date", end);
  }
  const { data: txs } = await txQuery;
  if (txs && txs.length > 0) {
    return txs.map((t) => ({
      ...t,
      source_text: t.financial_categories?.name ?? t.note ?? "Income",
    }));
  }

  let query = supabase
    .from("income")
    .select("*, farms(name)")
    .eq("owner_id", ctx.businessId)
    .order("date", { ascending: false });
  if (year && month) {
    const { start, end } = getMonthRange(year, month);
    query = query.gte("date", start).lte("date", end);
  }
  const { data } = await query;
  return data ?? [];
}

export async function createIncome(data: {
  farm_id?: string;
  date: string;
  source_text: string;
  amount: number;
  note?: string;
  account_id?: string;
  category_id?: string;
  operation_id?: string;
}) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();

  const { data: income, error } = await supabase
    .from("income")
    .insert({
      owner_id: ctx.businessId,
      farm_id: data.farm_id || null,
      date: data.date,
      source_text: data.source_text,
      amount: data.amount,
      note: data.note || null,
    })
    .select()
    .single();
  if (error) return { error: error.message };

  if (data.account_id && data.category_id) {
    await supabase.from("transactions").insert({
      owner_id: ctx.businessId,
      date: data.date,
      type: "income",
      amount: data.amount,
      account_id: data.account_id,
      category_id: data.category_id,
      farm_id: data.farm_id || null,
      note: data.note || data.source_text,
      created_by: ctx.userId,
      operation_id: data.operation_id ?? crypto.randomUUID(),
      source_table: "income",
      source_id: income.id,
    });
  }

  revalidatePath("/income");
  revalidatePath("/accounts");
  revalidatePath("/");
  return { success: true };
}

export async function deleteIncome(id: string) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();
  const { error } = await supabase
    .from("income")
    .delete()
    .eq("id", id)
    .eq("owner_id", ctx.businessId);
  if (error) return { error: error.message };
  revalidatePath("/income");
  return { success: true };
}

export async function getMonthIncomeTotal(year: number, month: number) {
  const income = await getIncome(year, month);
  return income.reduce((sum, i) => sum + Number(i.amount), 0);
}
