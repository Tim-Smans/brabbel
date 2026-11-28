"use server";
import { getCurrentUserId } from "@/lib/auth";
import { loadGame, performAction, playBotTurn } from "@/lib/games";
import type { ActionOutcome, OnlineGameView } from "@/lib/types";

export async function getGameAction(gameId: string): Promise<OnlineGameView | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  return loadGame(String(gameId), userId);
}

export async function botTurnAction(gameId: string): Promise<ActionOutcome> {
  const userId = await getCurrentUserId();
  if (!userId) return { ok: false, error: { code: "not-logged-in", message: "Je bent niet ingelogd." } };
  try {
    return await playBotTurn(String(gameId), userId);
  } catch (e) {
    console.error(e);
    return { ok: false, error: { code: "server", message: "De bot struikelde. Probeer het nog eens." } };
  }
}

export async function gameAction(gameId: string, action: unknown): Promise<ActionOutcome> {
  const userId = await getCurrentUserId();
  if (!userId) return { ok: false, error: { code: "not-logged-in", message: "Je bent niet ingelogd." } };
  try {
    return await performAction(String(gameId), userId, action);
  } catch (e) {
    console.error(e);
    return { ok: false, error: { code: "server", message: "Er ging iets mis op de server. Probeer het nog eens." } };
  }
}
