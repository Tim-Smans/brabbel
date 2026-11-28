import { NextResponse, type NextRequest } from "next/server";
import { safeNext, syncProfile } from "@/lib/auth";
import { syncDiscordGuilds } from "@/lib/discordFriends";
import { createSupabaseServer } from "@/lib/supabase/server";

/** Discord → Supabase → here, with a one-time `code` to exchange for a session. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code) {
    const supabase = await createSupabaseServer();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      await syncProfile(data.user);
      // The Discord token is only available right now, at login.
      await syncDiscordGuilds(data.user.id, data.session?.provider_token);
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
