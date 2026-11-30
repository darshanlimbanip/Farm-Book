"use server";

import { createClient } from "@/lib/supabase/server";
import type { MembershipRole } from "@/lib/auth/roles";
import { can, type Permission } from "@/lib/auth/roles";
import type { Locale } from "@/lib/types";

export interface SessionContext {
  userId: string;
  email: string | null;
  businessId: string;
  role: MembershipRole;
  businessName: string | null;
  preferredLanguage: Locale;
}

export async function getSessionContext(): Promise<SessionContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: membership } = await supabase
    .from("memberships")
    .select("business_id, role, status")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!membership) return null;

  const { data: business } = await supabase
    .from("owners")
    .select("id, name, preferred_language")
    .eq("id", membership.business_id)
    .single();

  if (!business) return null;

  return {
    userId: user.id,
    email: user.email ?? null,
    businessId: business.id,
    role: membership.role as MembershipRole,
    businessName: business.name,
    preferredLanguage: (business.preferred_language as Locale) ?? "gu",
  };
}

export async function requireSession(
  permission?: Permission
): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (!ctx) throw new Error("Not authenticated");
  if (permission && !can(ctx.role, permission)) {
    throw new Error("Forbidden");
  }
  return ctx;
}

/** @deprecated Use getSessionContext / requireSession */
export async function getOwner() {
  const ctx = await getSessionContext();
  if (!ctx) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("owners")
    .select("*")
    .eq("id", ctx.businessId)
    .single();
  return data;
}
