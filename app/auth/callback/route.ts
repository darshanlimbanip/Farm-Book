import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureBusinessForUser } from "@/lib/actions/auth";
import type { Locale } from "@/lib/types";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      const meta = data.user.user_metadata as {
        name?: string;
        preferred_language?: Locale;
      };
      await ensureBusinessForUser(
        data.user.id,
        data.user.email ?? "",
        meta.name ?? "Owner",
        meta.preferred_language ?? "gu"
      );
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback`);
}
