"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";

export async function getFertiliserApplications(filters?: {
  farm_id?: string;
  start?: string;
  end?: string;
}) {
  const ctx = await requireSession("fertiliser");
  const supabase = await createClient();
  let query = supabase
    .from("fertiliser_applications")
    .select("*, farms(name)")
    .eq("owner_id", ctx.businessId)
    .order("applied_on", { ascending: false });
  if (filters?.farm_id) query = query.eq("farm_id", filters.farm_id);
  if (filters?.start) query = query.gte("applied_on", filters.start);
  if (filters?.end) query = query.lte("applied_on", filters.end);
  const { data } = await query;
  return data ?? [];
}

export async function createFertiliserApplication(formData: FormData) {
  const ctx = await requireSession("fertiliser");
  const supabase = await createClient();

  const farm_id = String(formData.get("farm_id") ?? "");
  const applied_on = String(formData.get("applied_on") ?? "");
  const product_name = String(formData.get("product_name") ?? "") || null;
  const crop_plot = String(formData.get("crop_plot") ?? "") || null;
  const quantityRaw = formData.get("quantity");
  const quantity = quantityRaw ? Number(quantityRaw) : null;
  const unit = String(formData.get("unit") ?? "") || null;
  const note = String(formData.get("note") ?? "") || null;
  const photo = formData.get("photo");

  let photo_path: string | null = null;
  if (photo instanceof File && photo.size > 0) {
    const id = crypto.randomUUID();
    const path = `${ctx.businessId}/${farm_id}/${id}.jpg`;
    const { error: upErr } = await supabase.storage
      .from("fertiliser-photos")
      .upload(path, photo, { contentType: "image/jpeg", upsert: false });
    if (upErr) return { error: upErr.message };
    photo_path = path;
  }

  const { error } = await supabase.from("fertiliser_applications").insert({
    owner_id: ctx.businessId,
    farm_id,
    applied_on,
    product_name,
    crop_plot,
    quantity,
    unit,
    note,
    photo_path,
    created_by: ctx.userId,
  });
  if (error) {
    if (photo_path) {
      await supabase.storage.from("fertiliser-photos").remove([photo_path]);
    }
    return { error: error.message };
  }
  revalidatePath("/fertiliser");
  return { success: true };
}

export async function getLastFertiliser() {
  const ctx = await requireSession("dashboard");
  const supabase = await createClient();
  const { data } = await supabase
    .from("fertiliser_applications")
    .select("*, farms(name)")
    .eq("owner_id", ctx.businessId)
    .order("applied_on", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}
