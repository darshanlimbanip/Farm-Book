"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";

export async function getFarms(includeArchived = false) {
  const ctx = await requireSession("farms");
  const supabase = await createClient();
  let query = supabase
    .from("farms")
    .select("*")
    .eq("owner_id", ctx.businessId)
    .order("created_at", { ascending: false });
  if (!includeArchived) query = query.eq("is_archived", false);
  const { data } = await query;
  return data ?? [];
}

export async function createFarm(data: {
  name: string;
  location_text: string;
  acres: number;
}) {
  const ctx = await requireSession("farms");
  const supabase = await createClient();
  const { error } = await supabase.from("farms").insert({
    owner_id: ctx.businessId,
    name: data.name.trim(),
    location_text: data.location_text,
    acres: data.acres,
  });
  if (error) return { error: error.message };
  revalidatePath("/farms");
  return { success: true };
}

export async function updateFarm(
  id: string,
  data: { name: string; location_text: string; acres: number }
) {
  const ctx = await requireSession("farms");
  const supabase = await createClient();
  const { error } = await supabase
    .from("farms")
    .update(data)
    .eq("id", id)
    .eq("owner_id", ctx.businessId);
  if (error) return { error: error.message };
  revalidatePath("/farms");
  return { success: true };
}

export async function archiveFarm(id: string) {
  const ctx = await requireSession("farms");
  const supabase = await createClient();
  const { error } = await supabase
    .from("farms")
    .update({ is_archived: true, archived_at: new Date().toISOString() })
    .eq("id", id)
    .eq("owner_id", ctx.businessId);
  if (error) return { error: error.message };
  revalidatePath("/farms");
  return { success: true };
}

export async function deleteFarm(id: string) {
  return archiveFarm(id);
}
