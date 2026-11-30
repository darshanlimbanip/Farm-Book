"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import type { AttendanceStatus } from "@/lib/types";

export async function getAttendanceForDate(date: string) {
  await requireSession("attendance");
  const supabase = await createClient();
  const { data } = await supabase.from("attendance").select("*").eq("date", date);
  return data ?? [];
}

export async function markAttendance(data: {
  worker_id: string;
  farm_id: string;
  date: string;
  status: AttendanceStatus;
  operation_id?: string;
}) {
  const ctx = await requireSession("attendance");
  const supabase = await createClient();

  const { data: worker } = await supabase
    .from("workers")
    .select("id, daily_wage, owner_id")
    .eq("id", data.worker_id)
    .eq("owner_id", ctx.businessId)
    .single();
  if (!worker) return { error: "Worker not found" };

  // Surface existing mark at another farm
  const { data: existing } = await supabase
    .from("attendance")
    .select("*")
    .eq("worker_id", data.worker_id)
    .eq("date", data.date)
    .maybeSingle();

  if (existing && existing.farm_id !== data.farm_id) {
    return {
      error: "already_marked_other_farm",
      existingFarmId: existing.farm_id as string,
      existingStatus: existing.status as AttendanceStatus,
    };
  }

  const wageRate = Number(worker.daily_wage);
  const { error } = await supabase.from("attendance").upsert(
    {
      worker_id: data.worker_id,
      farm_id: data.farm_id,
      date: data.date,
      status: data.status,
      wage_rate: wageRate,
    },
    { onConflict: "worker_id,date" }
  );
  if (error) return { error: error.message };
  revalidatePath("/attendance");
  revalidatePath("/payroll");
  return { success: true };
}

export async function getWorkerAttendance(
  workerId: string,
  startDate: string,
  endDate: string
) {
  await requireSession("attendance");
  const supabase = await createClient();
  const { data } = await supabase
    .from("attendance")
    .select("*")
    .eq("worker_id", workerId)
    .gte("date", startDate)
    .lte("date", endDate);
  return data ?? [];
}
