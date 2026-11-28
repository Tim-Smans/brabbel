"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth";
import { DEV_USER_COOKIE, IS_DEV, TEST_USER } from "@/lib/dev";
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

/** Dev only: log in as the permanent test account (e.g. in an incognito window). */
export async function signInAsTester(formData: FormData) {
  if (!IS_DEV) redirect("/login");
  const next = safeNext(formData.get("next")?.toString());
  (await cookies()).set(DEV_USER_COOKIE, TEST_USER.id, { httpOnly: true, sameSite: "lax", path: "/" });
  redirect(next);
}

export async function signOut() {
  if (IS_DEV) (await cookies()).delete(DEV_USER_COOKIE);
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut();
  redirect("/login");
}
