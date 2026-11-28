"use client";
import { createBrowserClient } from "@supabase/ssr";

/** Supabase client for the browser (realtime subscriptions). */
export function createSupabaseBrowser() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
