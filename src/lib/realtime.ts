import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "@/lib/env";

let client: SupabaseClient | null = null;

/**
 * Tell everyone watching `topic` that something changed. The payload never
 * contains secrets (only a version number or an id): clients refetch their own
 * filtered view through a server action.
 */
export async function notify(topic: string, payload: Record<string, unknown>) {
  client ??= createClient(supabaseUrl(), supabaseKey(), { auth: { persistSession: false } });
  const channel = client.channel(topic);
  try {
    await channel.httpSend("update", payload);
  } catch (error) {
    // A missed ping is not fatal: clients also refetch on focus.
    console.error(`[realtime] notify ${topic} failed`, error);
  } finally {
    await client.removeChannel(channel);
  }
}

export const lobbyTopic = (lobbyId: string) => `lobby:${lobbyId}`;
export const gameTopic = (gameId: string) => `game:${gameId}`;
