"use server";

import type { OfflineActionType } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";

const ALLOWED: OfflineActionType[] = [
  "attendance",
  "fertiliser",
  "farm",
  "worker",
  "worker_farm_assignment",
];

export async function syncOfflineAction(data: {
  type: OfflineActionType;
  action: "create" | "update" | "delete";
  payload: Record<string, unknown>;
}): Promise<{ success: boolean; error?: string }> {
  if (!ALLOWED.includes(data.type)) {
    return { success: false, error: "Action must be online" };
  }

  try {
    const ctx = await requireSession();
    const supabase = await createClient();
    const { type, action, payload } = data;

    // Re-validate membership business matches payload when present
    if (
      payload.owner_id &&
      payload.owner_id !== ctx.businessId
    ) {
      return { success: false, error: "Business mismatch — quarantined" };
    }

    switch (type) {
      case "attendance": {
        const { error } = await supabase.from("attendance").upsert(
          {
            worker_id: payload.worker_id as string,
            farm_id: payload.farm_id as string,
            date: payload.date as string,
            status: payload.status as string,
            wage_rate: payload.wage_rate as number | undefined,
          },
          { onConflict: "worker_id,date" }
        );
        if (error) return { success: false, error: error.message };
        break;
      }
      case "farm": {
        if (action === "create") {
          const { error } = await supabase.from("farms").insert({
            owner_id: ctx.businessId,
            name: payload.name as string,
            location_text: payload.location_text as string,
            acres: payload.acres as number,
          });
          if (error) return { success: false, error: error.message };
        } else if (action === "update") {
          const { error } = await supabase
            .from("farms")
            .update({
              name: payload.name as string,
              location_text: payload.location_text as string,
              acres: payload.acres as number,
            })
            .eq("id", payload.id as string)
            .eq("owner_id", ctx.businessId);
          if (error) return { success: false, error: error.message };
        } else if (action === "delete") {
          const { error } = await supabase
            .from("farms")
            .update({
              is_archived: true,
              archived_at: new Date().toISOString(),
            })
            .eq("id", payload.id as string)
            .eq("owner_id", ctx.businessId);
          if (error) return { success: false, error: error.message };
        }
        break;
      }
      case "worker": {
        if (action === "create") {
          const { error } = await supabase.from("workers").insert({
            owner_id: ctx.businessId,
            name: payload.name as string,
            phone: (payload.phone as string) || null,
            daily_wage: payload.daily_wage as number,
            photo_url: (payload.photo_url as string) || null,
            is_active: true,
          });
          if (error) return { success: false, error: error.message };
        } else if (action === "update") {
          const { error } = await supabase
            .from("workers")
            .update({
              name: payload.name as string,
              phone: (payload.phone as string) || null,
              daily_wage: payload.daily_wage as number,
              photo_url: (payload.photo_url as string) || null,
              is_active: payload.is_active as boolean,
            })
            .eq("id", payload.id as string)
            .eq("owner_id", ctx.businessId);
          if (error) return { success: false, error: error.message };
        }
        break;
      }
      case "worker_farm_assignment": {
        if (action === "create") {
          const { error } = await supabase
            .from("worker_farm_assignments")
            .insert({
              worker_id: payload.worker_id as string,
              farm_id: payload.farm_id as string,
            });
          if (error) return { success: false, error: error.message };
        } else if (action === "delete") {
          const { error } = await supabase
            .from("worker_farm_assignments")
            .delete()
            .eq("worker_id", payload.worker_id as string)
            .eq("farm_id", payload.farm_id as string);
          if (error) return { success: false, error: error.message };
        }
        break;
      }
      case "fertiliser":
        return { success: false, error: "Fertiliser sync via form upload" };
    }
    return { success: true };
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "Unknown error",
    };
  }
}
