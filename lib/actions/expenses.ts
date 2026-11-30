"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import type { ExpenseCategory } from "@/lib/types";
import { getMonthRange } from "@/lib/utils";

export async function getExpenses(year?: number, month?: number) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();

  // Prefer transactions; fall back to legacy expenses
  let txQuery = supabase
    .from("transactions")
    .select("*, farms(name), financial_categories(name), accounts(name)")
    .eq("owner_id", ctx.businessId)
    .eq("type", "expense")
    .is("payroll_kind", null)
    .order("date", { ascending: false });

  if (year && month) {
    const { start, end } = getMonthRange(year, month);
    txQuery = txQuery.gte("date", start).lte("date", end);
  }
  const { data: txs } = await txQuery;
  if (txs && txs.length > 0) return txs;

  let query = supabase
    .from("expenses")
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

export async function createExpense(data: {
  farm_id?: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  note?: string;
  photo_url?: string;
  account_id?: string;
  category_id?: string;
  operation_id?: string;
}) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();

  // Legacy insert for compatibility
  const { data: expense, error } = await supabase
    .from("expenses")
    .insert({
      owner_id: ctx.businessId,
      farm_id: data.farm_id || null,
      date: data.date,
      category: data.category,
      amount: data.amount,
      note: data.note || null,
      photo_url: data.photo_url || null,
    })
    .select()
    .single();
  if (error) return { error: error.message };

  if (data.account_id && data.category_id) {
    await supabase.from("transactions").insert({
      owner_id: ctx.businessId,
      date: data.date,
      type: "expense",
      amount: data.amount,
      account_id: data.account_id,
      category_id: data.category_id,
      farm_id: data.farm_id || null,
      note: data.note || null,
      photo_url: data.photo_url || null,
      created_by: ctx.userId,
      operation_id: data.operation_id ?? crypto.randomUUID(),
      source_table: "expenses",
      source_id: expense.id,
    });
  }

  revalidatePath("/expenses");
  revalidatePath("/accounts");
  revalidatePath("/");
  return { success: true };
}

export async function deleteExpense(id: string) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();
  const { error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", id)
    .eq("owner_id", ctx.businessId);
  if (error) return { error: error.message };
  revalidatePath("/expenses");
  return { success: true };
}

export async function getMonthExpenseTotal(year: number, month: number) {
  const expenses = await getExpenses(year, month);
  return expenses.reduce((sum, e) => sum + Number(e.amount), 0);
}
