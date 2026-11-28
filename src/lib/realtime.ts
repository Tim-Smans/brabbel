import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { supabaseKey, supabaseUrl } from "@/lib/env";

let client: SupabaseClient | null = null;

/**
 * Tell everyone watching `topic` that something changed. The payload never
 * contains secrets (only a version number or an id): clients refetch their own
 * filtered view through a server action.
 */
export function notify(topic: string, payload: Record<string, unknown>, event = "update"): void {
  // Send after the response is out: the acting player never waits for the ping.
  try {
    after(() => send(topic, payload, event));
  } catch {
    // Outside a request (scripts): just send.
    void send(topic, payload, event);
  }
}

async function send(topic: string, payload: Record<string, unknown>, event: string) {
  client ??= createClient(supabaseUrl(), supabaseKey(), { auth: { persistSession: false } });
  const channel = client.channel(topic);
  try {
    await channel.httpSend(event, payload);
  } catch (error) {
    // A missed ping is not fatal: clients also refetch on focus.
    console.error(`[realtime] notify ${topic} failed`, error);
  } finally {
    await client.removeChannel(channel);
  }
}

export const lobbyTopic = (lobbyId: string) => `lobby:${lobbyId}`;
export const gameTopic = (gameId: string) => `game:${gameId}`;
/** Personal channel: invites and friend requests for one user. */
export const userTopic = (userId: string) => `user:${userId}`;
