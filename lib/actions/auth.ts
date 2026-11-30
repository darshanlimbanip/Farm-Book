"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, requireSession } from "@/lib/auth/session";
import type { Locale } from "@/lib/types";
import type { MembershipRole } from "@/lib/auth/roles";

export async function setLocale(locale: Locale) {
  const cookieStore = await cookies();
  cookieStore.set("locale", locale, { path: "/", maxAge: 60 * 60 * 24 * 365 });
}

export async function signUp(data: {
  name: string;
  email: string;
  password: string;
  preferred_language: Locale;
}): Promise<{ success?: boolean; needsEmailConfirm?: boolean; error?: string }> {
  const supabase = await createClient();
  const email = data.email.trim().toLowerCase();

  const { data: authData, error } = await supabase.auth.signUp({
    email,
    password: data.password,
    options: {
      data: {
        name: data.name.trim(),
        preferred_language: data.preferred_language,
      },
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/callback`,
    },
  });

  if (error) return { error: error.message };
  if (!authData.user) return { error: "Signup failed" };

  // If session exists (email confirm disabled), create business now
  if (authData.session) {
    const setup = await ensureBusinessForUser(
      authData.user.id,
      email,
      data.name.trim(),
      data.preferred_language
    );
    if (setup.error) return { error: setup.error };
    await setLocale(data.preferred_language);
    return { success: true };
  }

  return { success: true, needsEmailConfirm: true };
}

export async function signIn(data: {
  email: string;
  password: string;
}): Promise<{ success?: boolean; error?: string }> {
  const supabase = await createClient();
  const { data: authData, error } = await supabase.auth.signInWithPassword({
    email: data.email.trim().toLowerCase(),
    password: data.password,
  });
  if (error) return { error: error.message };
  if (!authData.user) return { error: "Login failed" };

  // Ensure membership exists (retry-safe for confirmed email signup)
  const meta = authData.user.user_metadata as {
    name?: string;
    preferred_language?: Locale;
  };
  const setup = await ensureBusinessForUser(
    authData.user.id,
    authData.user.email ?? data.email,
    meta.name ?? "Owner",
    meta.preferred_language ?? "gu"
  );
  if (setup.error) {
    return {
      error: `Logged in, but business setup failed: ${setup.error}. Run supabase/schema.sql then migrations 001–004 in the SQL Editor.`,
    };
  }

  const ctx = await getSessionContext();
  if (!ctx) {
    return {
      error:
        "Logged in, but no business membership was found. Run schema.sql and migrations 001–004 in Supabase, then try again.",
    };
  }
  await setLocale(ctx.preferredLanguage);

  return { success: true };
}

export async function ensureBusinessForUser(
  userId: string,
  email: string,
  name: string,
  preferred_language: Locale
): Promise<{ success?: boolean; error?: string }> {
  const supabase = await createClient();

  // Accept invitation if any
  const { data: invite } = await supabase
    .from("invitations")
    .select("*")
    .eq("email", email.toLowerCase())
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (invite) {
    const { error: memErr } = await supabase.from("memberships").upsert(
      {
        user_id: userId,
        business_id: invite.business_id,
        role: invite.role,
        status: "active",
      },
      { onConflict: "user_id,business_id" }
    );
    if (memErr) return { error: memErr.message };

    await supabase
      .from("invitations")
      .update({ accepted_at: new Date().toISOString() })
      .eq("id", invite.id);

    return { success: true };
  }

  // Existing membership?
  const { data: existing } = await supabase
    .from("memberships")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();
  if (existing) return { success: true };

  // Create independent business (owners.id = userId for first owner)
  const { error: ownerErr } = await supabase.from("owners").upsert(
    {
      id: userId,
      email: email.toLowerCase(),
      phone: null,
      name,
      preferred_language,
    },
    { onConflict: "id" }
  );
  if (ownerErr) return { error: ownerErr.message };

  const { error: memErr } = await supabase.from("memberships").upsert(
    {
      user_id: userId,
      business_id: userId,
      role: "owner",
      status: "active",
    },
    { onConflict: "user_id,business_id" }
  );
  if (memErr) return { error: memErr.message };

  // Seed defaults (accounts/categories) — ignore errors if migration not applied yet
  await supabase.from("accounts").upsert(
    [
      {
        owner_id: userId,
        name: "Unassigned legacy account",
        is_legacy_unassigned: true,
      },
      { owner_id: userId, name: "Cash", is_legacy_unassigned: false },
    ],
    { onConflict: "owner_id,name", ignoreDuplicates: true }
  );

  return { success: true };
}

export async function requestPasswordReset(
  email: string
): Promise<{ success?: boolean; error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    email.trim().toLowerCase(),
    {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/reset-password`,
    }
  );
  if (error) return { error: error.message };
  return { success: true };
}

export async function updatePassword(
  password: string
): Promise<{ success?: boolean; error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { success: true };
}

export async function updateOwnerLanguage(locale: Locale) {
  await setLocale(locale);
  try {
    const ctx = await getSessionContext();
    if (!ctx) return { success: true };
    const supabase = await createClient();
    const { error } = await supabase
      .from("owners")
      .update({ preferred_language: locale })
      .eq("id", ctx.businessId);
    if (error) return { error: error.message };
  } catch {
    // Cookie locale still applied
  }
  return { success: true };
}

export async function updateProfile(data: {
  name: string;
  phone?: string;
}): Promise<{ success?: boolean; error?: string }> {
  const ctx = await requireSession("settings");
  const supabase = await createClient();
  const { error } = await supabase
    .from("owners")
    .update({
      name: data.name.trim(),
      phone: data.phone?.trim() || null,
    })
    .eq("id", ctx.businessId);
  if (error) return { error: error.message };
  return { success: true };
}

export async function savePinHash(pinHash: string | null) {
  const ctx = await requireSession("settings");
  const supabase = await createClient();
  const { error } = await supabase
    .from("owners")
    .update({ pin_hash: pinHash })
    .eq("id", ctx.userId);
  // PIN is per-user convenience; store on membership metadata via owners only if user is business record
  // Prefer localStorage keyed by userId; DB pin_hash kept for owner user match
  if (error && ctx.businessId === ctx.userId) {
    return { error: error.message };
  }
  return { success: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
}

export async function inviteMember(data: {
  email: string;
  role: MembershipRole;
}): Promise<{ success?: boolean; error?: string }> {
  const ctx = await requireSession("users");
  if (data.role === "owner") {
    // Allow inviting additional owners
  }
  const supabase = await createClient();
  const { error } = await supabase.from("invitations").upsert(
    {
      business_id: ctx.businessId,
      email: data.email.trim().toLowerCase(),
      role: data.role,
      invited_by: ctx.userId,
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      accepted_at: null,
      revoked_at: null,
    },
    { onConflict: "business_id,email" }
  );
  if (error) return { error: error.message };
  return { success: true };
}

export async function revokeMembership(
  membershipId: string
): Promise<{ success?: boolean; error?: string }> {
  const ctx = await requireSession("users");
  const supabase = await createClient();

  const { data: target } = await supabase
    .from("memberships")
    .select("*")
    .eq("id", membershipId)
    .eq("business_id", ctx.businessId)
    .single();
  if (!target) return { error: "Membership not found" };

  if (target.role === "owner") {
    const { count } = await supabase
      .from("memberships")
      .select("*", { count: "exact", head: true })
      .eq("business_id", ctx.businessId)
      .eq("role", "owner")
      .eq("status", "active");
    if ((count ?? 0) <= 1) {
      return { error: "Cannot revoke the last owner" };
    }
  }

  const { error } = await supabase
    .from("memberships")
    .update({ status: "revoked" })
    .eq("id", membershipId);
  if (error) return { error: error.message };
  return { success: true };
}

export async function listMembers() {
  const ctx = await requireSession("users");
  const supabase = await createClient();
  const { data } = await supabase
    .from("memberships")
    .select("id, user_id, role, status, created_at")
    .eq("business_id", ctx.businessId)
    .order("created_at");
  return data ?? [];
}

export async function listInvitations() {
  const ctx = await requireSession("users");
  const supabase = await createClient();
  const { data } = await supabase
    .from("invitations")
    .select("*")
    .eq("business_id", ctx.businessId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  return data ?? [];
}

export async function cancelInvitation(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  const ctx = await requireSession("users");
  const supabase = await createClient();
  const { error } = await supabase
    .from("invitations")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .eq("business_id", ctx.businessId);
  if (error) return { error: error.message };
  return { success: true };
}
