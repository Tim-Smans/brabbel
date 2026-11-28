"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext, syncProfile } from "@/lib/auth";
import { TEST_LOGIN_ENABLED } from "@/lib/testLogin"; // TEST-LOGIN
import { createSupabaseServer } from "@/lib/supabase/server";

export async function signInWithDiscord(formData: FormData) {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const next = safeNext(formData.get("next")?.toString());

  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "discord",
    options: {
      redirectTo: `${proto}://${host}/auth/callback?next=${encodeURIComponent(next)}`,
      // "guilds": which servers you're in, so friends from your Discord find each other.
      scopes: "identify guilds",
    },
  });
  if (error || !data.url) redirect("/login?error=auth");
  redirect(data.url);
}

// TEST-LOGIN: remove before release.
export async function signInAsTester(formData: FormData) {
  if (!TEST_LOGIN_ENABLED) redirect("/login");
  const name = (formData.get("name")?.toString().trim() || "Tester").slice(0, 20);
  const next = safeNext(formData.get("next")?.toString());

  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.auth.signInAnonymously({ options: { data: { full_name: `test_${name}` } } });
  if (error || !data.user) redirect(`/login?error=test&next=${encodeURIComponent(next)}`);
  await syncProfile(data.user);
  redirect(next);
}

export async function signOut() {
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut();
  redirect("/login");
}
