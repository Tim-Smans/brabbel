"use server";
import { getCurrentUser, getCurrentUserId } from "@/lib/auth";
import { brabbelboekList, leaderboard, profileStats } from "@/lib/stats";

/** Data for the in-game menu dialogs (lobby and game pages have no navigation). */

export async function leaderboardAction() {
  if (!(await getCurrentUserId())) return null;
  return leaderboard();
}

export async function brabbelboekAction() {
  if (!(await getCurrentUserId())) return null;
  return brabbelboekList();
}

export async function myUsernameAction() {
  return (await getCurrentUser())?.username ?? null;
}

export async function myStatsAction() {
  const user = await getCurrentUser();
  if (!user) return null;
  return profileStats(user.username);
}
