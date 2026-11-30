"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import {
  encryptField,
  last4,
} from "@/lib/crypto/worker-private";

export async function getWorkers(includeInactive = false) {
  const ctx = await requireSession("labour");
  const supabase = await createClient();
  let query = supabase
    .from("workers")
    .select(
      `*, labour_categories(id, name), worker_farm_assignments(farm_id, farms(id, name, location_text, acres))`
    )
    .eq("owner_id", ctx.businessId)
    .order("created_at", { ascending: false });
  if (!includeInactive) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (!error) return data ?? [];

  // Fallback if labour_categories / assignments relations are not migrated yet
  let fallback = supabase
    .from("workers")
    .select("*")
    .eq("owner_id", ctx.businessId)
    .order("created_at", { ascending: false });
  if (!includeInactive) fallback = fallback.eq("is_active", true);
  const { data: plain } = await fallback;
  return plain ?? [];
}

export async function getWorker(id: string) {
  const ctx = await requireSession("labour");
  const supabase = await createClient();
  const { data } = await supabase
    .from("workers")
    .select(
      `*, labour_categories(id, name), worker_farm_assignments(farm_id, farms(id, name, location_text, acres))`
    )
    .eq("id", id)
    .eq("owner_id", ctx.businessId)
    .single();
  return data;
}

export async function getLabourCategories(includeArchived = false) {
  const ctx = await requireSession("labour");
  const supabase = await createClient();
  let query = supabase
    .from("labour_categories")
    .select("*")
    .eq("owner_id", ctx.businessId)
    .order("name");
  if (!includeArchived) query = query.eq("is_archived", false);
  const { data } = await query;
  return data ?? [];
}

export async function createLabourCategory(name: string) {
  const ctx = await requireSession("labour");
  const supabase = await createClient();
  const { error } = await supabase.from("labour_categories").insert({
    owner_id: ctx.businessId,
    name: name.trim(),
  });
  if (error) return { error: error.message };
  revalidatePath("/labour");
  return { success: true };
}

export async function archiveLabourCategory(id: string) {
  const ctx = await requireSession("labour");
  const supabase = await createClient();
  const { error } = await supabase
    .from("labour_categories")
    .update({ is_archived: true })
    .eq("id", id)
    .eq("owner_id", ctx.businessId);
  if (error) return { error: error.message };
  revalidatePath("/labour");
  return { success: true };
}

export type BankDetailsInput = {
  bank_holder_name?: string;
  bank_account?: string;
  bank_ifsc?: string;
  bank_name?: string;
  bank_address?: string;
  upi_id?: string;
};

export async function createWorker(data: {
  name: string;
  phone?: string;
  daily_wage?: number;
  photo_url?: string;
  farm_ids?: string[];
  labour_category_id?: string;
  opening_balance?: number;
  opening_balance_direction?: "we_owe" | "worker_owes";
  opening_balance_date?: string;
  aadhaar?: string;
  pan?: string;
  bank?: BankDetailsInput;
}) {
  const ctx = await requireSession("labour");
  const supabase = await createClient();

  const { data: worker, error } = await supabase
    .from("workers")
    .insert({
      owner_id: ctx.businessId,
      name: data.name.trim(),
      phone: data.phone || null,
      daily_wage: data.daily_wage ?? 0,
      photo_url: data.photo_url || null,
      labour_category_id: data.labour_category_id || null,
      opening_balance: data.opening_balance ?? 0,
      opening_balance_direction: data.opening_balance_direction ?? "we_owe",
      opening_balance_date: data.opening_balance_date || null,
      is_active: true,
    })
    .select()
    .single();

  if (error || !worker) return { error: error?.message ?? "Failed" };

  if (data.farm_ids?.length) {
    await supabase.from("worker_farm_assignments").insert(
      data.farm_ids.map((farm_id) => ({
        worker_id: worker.id,
        farm_id,
      }))
    );
  }

  await supabase.from("worker_wage_rates").insert({
    worker_id: worker.id,
    daily_wage: data.daily_wage ?? 0,
    effective_from: new Date().toISOString().slice(0, 10),
  });

  if ((data.opening_balance ?? 0) !== 0) {
    const signed =
      (data.opening_balance_direction ?? "we_owe") === "we_owe"
        ? Number(data.opening_balance)
        : -Number(data.opening_balance);
    await supabase.from("worker_ledger_entries").insert({
      owner_id: ctx.businessId,
      worker_id: worker.id,
      date: data.opening_balance_date ?? new Date().toISOString().slice(0, 10),
      kind: "opening",
      amount: signed,
      note: "Opening balance",
      operation_id: `opening-${worker.id}`,
    });
  }

  await upsertWorkerPrivate(worker.id, ctx.businessId, data);

  revalidatePath("/workers");
  revalidatePath("/labour");
  return { success: true, worker };
}

async function upsertWorkerPrivate(
  workerId: string,
  businessId: string,
  data: {
    aadhaar?: string;
    pan?: string;
    bank?: BankDetailsInput;
  }
) {
  const supabase = await createClient();
  const row: Record<string, unknown> = {
    worker_id: workerId,
    owner_id: businessId,
    updated_at: new Date().toISOString(),
  };

  if (data.aadhaar) {
    row.aadhaar_cipher = encryptField(data.aadhaar.replace(/\s/g, ""));
    row.aadhaar_last4 = last4(data.aadhaar);
  }
  if (data.pan) {
    row.pan_cipher = encryptField(data.pan.toUpperCase());
    row.pan_last4 = last4(data.pan);
  }
  if (data.bank) {
    row.bank_holder_name = data.bank.bank_holder_name || null;
    row.bank_ifsc = data.bank.bank_ifsc || null;
    row.bank_name = data.bank.bank_name || null;
    row.bank_address = data.bank.bank_address || null;
    row.upi_id = data.bank.upi_id || null;
    if (data.bank.bank_account) {
      row.bank_account_cipher = encryptField(data.bank.bank_account);
      row.bank_account_last4 = last4(data.bank.bank_account);
    }
  }

  await supabase.from("worker_private").upsert(row);
}

export async function updateWorker(
  id: string,
  data: {
    name: string;
    phone?: string;
    daily_wage: number;
    photo_url?: string;
    is_active: boolean;
    farm_ids: string[];
    labour_category_id?: string;
    aadhaar?: string;
    pan?: string;
    bank?: BankDetailsInput;
  }
) {
  const ctx = await requireSession("labour");
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("workers")
    .select("daily_wage")
    .eq("id", id)
    .eq("owner_id", ctx.businessId)
    .single();

  const { error } = await supabase
    .from("workers")
    .update({
      name: data.name,
      phone: data.phone || null,
      daily_wage: data.daily_wage,
      photo_url: data.photo_url || null,
      is_active: data.is_active,
      labour_category_id: data.labour_category_id || null,
    })
    .eq("id", id)
    .eq("owner_id", ctx.businessId);

  if (error) return { error: error.message };

  if (existing && Number(existing.daily_wage) !== data.daily_wage) {
    await supabase.from("worker_wage_rates").upsert(
      {
        worker_id: id,
        daily_wage: data.daily_wage,
        effective_from: new Date().toISOString().slice(0, 10),
      },
      { onConflict: "worker_id,effective_from" }
    );
  }

  await supabase.from("worker_farm_assignments").delete().eq("worker_id", id);
  if (data.farm_ids.length > 0) {
    await supabase.from("worker_farm_assignments").insert(
      data.farm_ids.map((farm_id) => ({ worker_id: id, farm_id }))
    );
  }

  if (data.aadhaar || data.pan || data.bank) {
    await upsertWorkerPrivate(id, ctx.businessId, data);
  }

  revalidatePath("/workers");
  revalidatePath(`/workers/${id}`);
  return { success: true };
}

export async function toggleWorkerActive(id: string, is_active: boolean) {
  const ctx = await requireSession("labour");
  const supabase = await createClient();
  const { error } = await supabase
    .from("workers")
    .update({ is_active })
    .eq("id", id)
    .eq("owner_id", ctx.businessId);
  if (error) return { error: error.message };
  revalidatePath("/workers");
  return { success: true };
}

export async function getWorkerPrivateMasked(workerId: string) {
  const ctx = await requireSession("payroll");
  const supabase = await createClient();
  const { data } = await supabase
    .from("worker_private")
    .select(
      "aadhaar_last4, pan_last4, bank_account_last4, bank_holder_name, bank_ifsc, bank_name, bank_address, upi_id"
    )
    .eq("worker_id", workerId)
    .eq("owner_id", ctx.businessId)
    .maybeSingle();
  return data;
}

export async function uploadWorkerPhoto(
  workerId: string,
  formData: FormData
): Promise<{ url?: string; error?: string }> {
  const ctx = await requireSession("labour");
  const supabase = await createClient();
  const file = formData.get("photo") as File;
  if (!file) return { error: "No file" };
  const path = `${ctx.businessId}/${workerId}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from("worker-photos")
    .upload(path, file, { upsert: true });
  if (uploadError) return { error: uploadError.message };
  const {
    data: { publicUrl },
  } = supabase.storage.from("worker-photos").getPublicUrl(path);
  await supabase
    .from("workers")
    .update({ photo_url: publicUrl })
    .eq("id", workerId)
    .eq("owner_id", ctx.businessId);
  return { url: publicUrl };
}
