import { DEFAULT_LAYOUT_ID, getLayout } from "./layouts";
import type { DictLanguage, FeatureFlags, GameSettings, LegacyLanguage } from "./types";

export const DEFAULT_FEATURES: FeatureFlags = {
  bilingualBonus: 0,
  brabbelboek: true,
  disputes: true,
  failedDisputePenalty: "lose-turn",
};

/** Every dictionary, in display order. */
export const DICT_LANGUAGES: readonly DictLanguage[] = ["nl", "en", "de", "fr", "it", "sv", "ja"];

/** Languages written with Latin tiles; any combination of them can share one bag. */
export const LATIN_LANGUAGES: readonly DictLanguage[] = ["nl", "en", "de", "fr", "it", "sv"];

export function isDictLanguage(value: unknown): value is DictLanguage {
  return DICT_LANGUAGES.includes(value as DictLanguage);
}

export const DEFAULT_SETTINGS: GameSettings = {
  languages: ["nl"],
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

const LEGACY: Record<LegacyLanguage, DictLanguage[]> = { nl: ["nl"], en: ["en"], mix: ["nl", "en"] };

/**
 * The dictionaries of a game. Games and lobbies stored before multi-language
 * support only have the old `language` field.
 */
export function languagesOf(settings: Pick<GameSettings, "languages" | "language">): DictLanguage[] {
  if (Array.isArray(settings.languages) && settings.languages.length > 0) return settings.languages;
  return LEGACY[settings.language ?? "nl"] ?? ["nl"];
}

/** Deduplicate and sort into display order. Unknown entries are dropped. */
export function normalizeLanguages(input: readonly unknown[]): DictLanguage[] {
  return DICT_LANGUAGES.filter((l) => input.includes(l));
}

/**
 * Dictionaries consulted when the group votes on a disputed word: the game's
 * own languages plus Dutch and English (bots approve a word that exists there).
 */
export function voteLanguages(settings: Pick<GameSettings, "languages" | "language">): DictLanguage[] {
  return normalizeLanguages([...languagesOf(settings), "nl", "en"]);
}

export function resolveSettings(input: SettingsInput = {}): GameSettings {
  const { language, ...rest } = input;
  const settings: GameSettings = {
    ...DEFAULT_SETTINGS,
    ...rest,
    languages: normalizeLanguages(languagesOf({ languages: input.languages ?? [], language })),
    features: { ...DEFAULT_FEATURES, ...input.features },
  };
  getLayout(settings.layoutId); // throws on unknown layout
  if (settings.languages.length === 0) throw new Error("Unknown language");
  if (settings.languages.includes("ja") && settings.languages.length > 1) throw new Error("Japanese cannot be mixed");
  if (settings.rackSize < 1 || settings.rackSize > 10) throw new Error("Invalid rack size");
  if (settings.turnSeconds < 0 || settings.disputeSeconds < 0) throw new Error("Invalid timer");
  return settings;
}
