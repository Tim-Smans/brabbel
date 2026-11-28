"use server";
import { getCurrentUserId } from "@/lib/auth";
import { dismissSuggestion, friendSuggestions } from "@/lib/discordFriends";
import * as social from "@/lib/social";
import type { ChatMessage, FriendSuggestion, FriendsOverview, InviteView } from "@/lib/types";

type Result<T = null> = { ok: true; value: T } | { ok: false; error: string };

async function run<T>(fn: (userId: string) => Promise<T>): Promise<Result<T>> {
  const userId = await getCurrentUserId();
  if (!userId) return { ok: false, error: "Je bent niet ingelogd." };
  try {
    return { ok: true, value: await fn(userId) };
  } catch (e) {
    if (e instanceof social.SocialError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Er ging iets mis." };
  }
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

export async function sendChatAction(lobbyId: string, text: string): Promise<Result> {
  return run(async (me) => {
    await social.sendChat(str(lobbyId), me, str(text));
    return null;
  });
}

export async function listChatAction(lobbyId: string, afterId: number): Promise<Result<ChatMessage[]>> {
  return run((me) => social.listChat(str(lobbyId), me, Number.isInteger(afterId) ? afterId : 0));
}

export async function friendsAction(): Promise<Result<FriendsOverview>> {
  return run((me) => social.friendsOverview(me));
}

export async function addFriendAction(username: string): Promise<Result> {
  return run(async (me) => {
    await social.sendFriendRequest(me, str(username));
    return null;
  });
}

export async function acceptFriendAction(requesterId: string): Promise<Result> {
  return run(async (me) => {
    await social.acceptFriend(me, str(requesterId));
    return null;
  });
}

export async function removeFriendAction(otherId: string): Promise<Result> {
  return run(async (me) => {
    await social.removeFriend(me, str(otherId));
    return null;
  });
}

export async function suggestionsAction(): Promise<Result<FriendSuggestion[]>> {
  return run((me) => friendSuggestions(me));
}

export async function dismissSuggestionAction(otherId: string): Promise<Result> {
  return run(async (me) => {
    await dismissSuggestion(me, str(otherId));
    return null;
  });
}

export async function inviteAction(lobbyId: string, friendId: string): Promise<Result> {
  return run(async (me) => {
    await social.inviteToLobby(str(lobbyId), me, str(friendId));
    return null;
  });
}

export async function invitesAction(): Promise<Result<InviteView[]>> {
  return run((me) => social.pendingInvites(me));
}

export async function dismissInviteAction(inviteId: number): Promise<Result> {
  return run(async (me) => {
    await social.dismissInvite(me, Number(inviteId));
    return null;
  });
}
