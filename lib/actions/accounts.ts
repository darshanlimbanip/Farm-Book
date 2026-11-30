"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";

export async function getAccounts(includeArchived = false) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();
  let query = supabase
    .from("accounts")
    .select("*")
    .eq("owner_id", ctx.businessId)
    .order("name");
  if (!includeArchived) query = query.eq("is_archived", false);
  const { data } = await query;
  return data ?? [];
}

export async function createAccount(data: {
  name: string;
  opening_balance?: number;
  opening_date?: string;
}) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").insert({
    owner_id: ctx.businessId,
    name: data.name.trim(),
    opening_balance: data.opening_balance ?? 0,
    opening_date: data.opening_date ?? new Date().toISOString().slice(0, 10),
  });
  if (error) return { error: error.message };
  revalidatePath("/accounts");
  return { success: true };
}

export async function archiveAccount(id: string) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();
  const { error } = await supabase
    .from("accounts")
    .update({ is_archived: true })
    .eq("id", id)
    .eq("owner_id", ctx.businessId);
  if (error) return { error: error.message };
  revalidatePath("/accounts");
  return { success: true };
}

export async function getFinancialCategories(
  kind?: "income" | "expense",
  includeArchived = false
) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();
  let query = supabase
    .from("financial_categories")
    .select("*")
    .eq("owner_id", ctx.businessId)
    .order("name");
  if (kind) query = query.eq("kind", kind);
  if (!includeArchived) query = query.eq("is_archived", false);
  const { data } = await query;
  return data ?? [];
}

export async function createFinancialCategory(data: {
  kind: "income" | "expense";
  name: string;
}) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();
  const { error } = await supabase.from("financial_categories").insert({
    owner_id: ctx.businessId,
    kind: data.kind,
    name: data.name.trim(),
  });
  if (error) return { error: error.message };
  revalidatePath("/accounts");
  return { success: true };
}

export async function archiveFinancialCategory(id: string) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();
  const { error } = await supabase
    .from("financial_categories")
    .update({ is_archived: true })
    .eq("id", id)
    .eq("owner_id", ctx.businessId);
  if (error) return { error: error.message };
  revalidatePath("/accounts");
  return { success: true };
}

export async function getAccountBalance(accountId: string, asOf?: string) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();
  const { data: account } = await supabase
    .from("accounts")
    .select("*")
    .eq("id", accountId)
    .eq("owner_id", ctx.businessId)
    .single();
  if (!account) return null;

  let txQuery = supabase
    .from("transactions")
    .select("type, amount")
    .eq("account_id", accountId)
    .eq("owner_id", ctx.businessId);
  if (asOf) txQuery = txQuery.lte("date", asOf);

  const { data: txs } = await txQuery;
  let balance = Number(account.opening_balance);
  for (const t of txs ?? []) {
    if (t.type === "income" || t.type === "reversal") {
      balance += Number(t.amount);
    } else {
      balance -= Number(t.amount);
    }
  }
  return { account, balance };
}
