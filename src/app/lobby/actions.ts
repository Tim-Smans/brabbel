"use server";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import * as lobbies from "@/lib/lobbies";
import type { LobbyView } from "@/lib/types";

type Result<T = null> = { ok: true; value: T } | { ok: false; error: string };

async function run<T>(fn: (userId: string) => Promise<T>): Promise<Result<T>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Je bent niet ingelogd." };
  try {
    return { ok: true, value: await fn(user.id) };
  } catch (e) {
    if (e instanceof lobbies.LobbyError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Er ging iets mis." };
  }
}

const cleanCode = (code: unknown) => String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);

export async function createLobbyAction() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const code = await lobbies.createLobby(user.id);
  redirect(`/lobby/${code}`);
}

/** From the "join with code" form on the home page. */
export async function goToLobbyAction(formData: FormData) {
  redirect(`/lobby/${cleanCode(formData.get("code"))}`);
}

export async function getLobbyAction(code: string): Promise<Result<LobbyView | null>> {
  return run(() => lobbies.getLobbyView(cleanCode(code)));
}

export async function joinLobbyAction(code: string) {
  return run((userId) => lobbies.joinLobby(cleanCode(code), userId));
}

export async function leaveLobbyAction(code: string) {
  const result = await run((userId) => lobbies.leaveLobby(cleanCode(code), userId));
  if (result.ok) redirect("/");
  return result;
}

export async function setReadyAction(code: string, ready: boolean) {
  return run((userId) => lobbies.setReady(cleanCode(code), userId, ready === true));
}

export async function updateSettingsAction(code: string, settings: unknown) {
  return run((userId) => lobbies.updateSettings(cleanCode(code), userId, settings));
}

export async function startGameAction(code: string) {
  return run((userId) => lobbies.startGame(cleanCode(code), userId));
}
