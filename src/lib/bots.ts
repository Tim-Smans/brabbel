import { botLevel, type BotLevel } from "@/engine";

/** Display info for bots (safe for client and server). */
export const BOT_INFO: Record<BotLevel, { name: string; label: string; blurb: string }> = {
  easy: { name: "Bram", label: "Makkelijk", blurb: "Legt rustig wat woordjes." },
  normal: { name: "Bella", label: "Normaal", blurb: "Kent haar woorden." },
  hard: { name: "Brabbelmeester", label: "Moeilijk", blurb: "Kiest altijd de hoogste score." },
};

export function botName(id: string): string {
  const [, , n] = id.split(":");
  const base = BOT_INFO[botLevel(id)].name;
  return `🤖 ${base}${n && n !== "1" ? ` ${n}` : ""}`;
}

export function newBotId(level: BotLevel, existing: string[]): string {
  let n = 1;
  while (existing.includes(`bot:${level}:${n}`)) n++;
  return `bot:${level}:${n}`;
}
