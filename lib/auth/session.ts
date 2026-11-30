"use server";

import { redirect } from "next/navigation";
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

  const { data: membership, error: membershipError } = await supabase
    .from("memberships")
    .select("business_id, role, status")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  // Table missing / RLS / migrations not applied → treat as no session
  if (membershipError || !membership) return null;

  const { data: business, error: businessError } = await supabase
    .from("owners")
    .select("id, name, preferred_language")
    .eq("id", membership.business_id)
    .maybeSingle();

  if (businessError || !business) return null;

  return {
    userId: user.id,
    email: user.email ?? null,
    businessId: business.id,
    role: membership.role as MembershipRole,
    businessName: business.name,
    preferredLanguage: (business.preferred_language as Locale) ?? "gu",
  };
}

/**
 * Ensures an active business membership exists. Call after auth when
 * getSessionContext() is null (e.g. first login before migrations were clear).
 */
export async function ensureSessionContext(): Promise<SessionContext | null> {
  let ctx = await getSessionContext();
  if (ctx) return ctx;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const meta = user.user_metadata as {
    name?: string;
    preferred_language?: Locale;
  };
  const { ensureBusinessForUser } = await import("@/lib/actions/auth");
  const setup = await ensureBusinessForUser(
    user.id,
    user.email ?? "",
    meta.name ?? "Owner",
    meta.preferred_language ?? "gu"
  );
  if (setup.error) {
    console.error("[ensureSessionContext]", setup.error);
    return null;
  }

  ctx = await getSessionContext();
  return ctx;
}

export async function requireSession(
  permission?: Permission
): Promise<SessionContext> {
  const ctx = await ensureSessionContext();
  if (!ctx) {
    // Prefer redirect over throw so Server Components don't show a 500
    redirect("/login?error=setup");
  }
  if (permission && !can(ctx.role, permission)) {
    redirect("/?error=forbidden");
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
