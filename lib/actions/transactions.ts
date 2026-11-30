"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";

export async function getTransactions(filters: {
  start?: string;
  end?: string;
  farm_id?: string;
  account_id?: string;
  type?: "income" | "expense";
  category_id?: string;
  search?: string;
}) {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();
  let query = supabase
    .from("transactions")
    .select(
      "*, accounts(name), financial_categories(name, kind), farms(name)"
    )
    .eq("owner_id", ctx.businessId)
    .in("type", ["income", "expense", "reversal", "adjustment"])
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });

  if (filters.start) query = query.gte("date", filters.start);
  if (filters.end) query = query.lte("date", filters.end);
  if (filters.farm_id) query = query.eq("farm_id", filters.farm_id);
  if (filters.account_id) query = query.eq("account_id", filters.account_id);
  if (filters.type) query = query.eq("type", filters.type);
  if (filters.category_id) query = query.eq("category_id", filters.category_id);

  const { data } = await query;
  let rows = data ?? [];
  if (filters.search) {
    const q = filters.search.toLowerCase();
    rows = rows.filter(
      (r) =>
        (r.note ?? "").toLowerCase().includes(q) ||
        (r.financial_categories?.name ?? "").toLowerCase().includes(q)
    );
  }
  return rows;
}

export async function createTransaction(data: {
  date: string;
  type: "income" | "expense";
  amount: number;
  account_id: string;
  category_id: string;
  farm_id?: string;
  note?: string;
  photo_url?: string;
  operation_id: string;
}) {
  const ctx = await requireSession("accounts");
  if (data.amount <= 0) return { error: "Amount must be positive" };

  const supabase = await createClient();
  const { error } = await supabase.from("transactions").insert({
    owner_id: ctx.businessId,
    date: data.date,
    type: data.type,
    amount: data.amount,
    account_id: data.account_id,
    category_id: data.category_id,
    farm_id: data.farm_id || null,
    note: data.note || null,
    photo_url: data.photo_url || null,
    created_by: ctx.userId,
    operation_id: data.operation_id,
  });

  if (error) {
    if (error.code === "23505") return { success: true, duplicate: true };
    return { error: error.message };
  }
  revalidatePath("/accounts");
  revalidatePath("/");
  return { success: true };
}

export async function reverseTransaction(
  id: string,
  operation_id: string
): Promise<{ success?: boolean; error?: string }> {
  const ctx = await requireSession("accounts");
  const supabase = await createClient();
  const { data: original } = await supabase
    .from("transactions")
    .select("*")
    .eq("id", id)
    .eq("owner_id", ctx.businessId)
    .single();
  if (!original) return { error: "Not found" };

  const { error } = await supabase.from("transactions").insert({
    owner_id: ctx.businessId,
    date: new Date().toISOString().slice(0, 10),
    type: "reversal",
    amount: original.amount,
    account_id: original.account_id,
    category_id: original.category_id,
    farm_id: original.farm_id,
    note: `Reversal of ${id}`,
    created_by: ctx.userId,
    operation_id,
    reverses_id: id,
  });
  if (error) {
    if (error.code === "23505") return { success: true };
    return { error: error.message };
  }
  revalidatePath("/accounts");
  return { success: true };
}
