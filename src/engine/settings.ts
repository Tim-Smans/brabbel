import { DEFAULT_LAYOUT_ID, getLayout } from "./layouts";
import type { FeatureFlags, GameSettings } from "./types";

export const DEFAULT_FEATURES: FeatureFlags = {
  bilingualBonus: 0,
  brabbelboek: true,
  disputes: true,
  failedDisputePenalty: "lose-turn",
};

export const DEFAULT_SETTINGS: GameSettings = {
  language: "nl",
  layoutId: DEFAULT_LAYOUT_ID,
  rackSize: 7,
  bingoBonus: 50,
  turnSeconds: 120,
  disputeSeconds: 30,
  features: DEFAULT_FEATURES,
};

export type SettingsInput = Partial<Omit<GameSettings, "features">> & {
  features?: Partial<FeatureFlags>;
};

export function resolveSettings(input: SettingsInput = {}): GameSettings {
  const settings: GameSettings = {
    ...DEFAULT_SETTINGS,
    ...input,
    features: { ...DEFAULT_FEATURES, ...input.features },
  };
  getLayout(settings.layoutId); // throws on unknown layout
  if (!["nl", "en", "mix"].includes(settings.language)) throw new Error("Unknown language");
  if (settings.rackSize < 1 || settings.rackSize > 10) throw new Error("Invalid rack size");
  if (settings.turnSeconds < 0 || settings.disputeSeconds < 0) throw new Error("Invalid timer");
  return settings;
}
