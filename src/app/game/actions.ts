"use server";
import { getCurrentUser } from "@/lib/auth";
import { loadGame, performAction } from "@/lib/games";
import type { ActionOutcome, OnlineGameView } from "@/lib/types";

export async function getGameAction(gameId: string): Promise<OnlineGameView | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  return loadGame(String(gameId), user.id);
}

export async function gameAction(gameId: string, action: unknown): Promise<ActionOutcome> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: { code: "not-logged-in", message: "Je bent niet ingelogd." } };
  try {
    return await performAction(String(gameId), user.id, action);
  } catch (e) {
    console.error(e);
    return { ok: false, error: { code: "server", message: "Er ging iets mis op de server. Probeer het nog eens." } };
  }
}
