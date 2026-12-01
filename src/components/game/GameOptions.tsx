"use client";
import { LATIN_LANGUAGES, type DictLanguage, type FeatureFlags } from "@/engine";

export interface GameOptionsValue {
  languages: DictLanguage[];
  features: FeatureFlags;
}

export const LANGUAGE_INFO: Record<DictLanguage, { flag: string; label: string; hint: string }> = {
  nl: { flag: "🇳🇱", label: "Nederlands", hint: "Met de IJ-steen" },
  en: { flag: "🇬🇧", label: "English", hint: "Engelse woorden" },
  de: { flag: "🇩🇪", label: "Deutsch", hint: "Ä Ö Ü als AE OE UE" },
  fr: { flag: "🇫🇷", label: "Français", hint: "Zonder accenten" },
  it: { flag: "🇮🇹", label: "Italiano", hint: "Zonder accenten" },
  sv: { flag: "🇸🇪", label: "Svenska", hint: "Met Å Ä Ö" },
  ja: { flag: "🇯🇵", label: "日本語", hint: "Hiragana met romaji · alleen los" },
};

/** Short label for a set of languages, e.g. "🇳🇱 🇬🇧" or "🌍 Alle talen". */
export function languagesLabel(languages: DictLanguage[]): string {
  if (languages.length === 1) return `${LANGUAGE_INFO[languages[0]].flag} ${LANGUAGE_INFO[languages[0]].label}`;
  if (LATIN_LANGUAGES.every((l) => languages.includes(l))) return "🌍 Alle talen";
  return languages.map((l) => LANGUAGE_INFO[l].flag).join(" ");
}

/** Language and house rules. Shared by the local setup and the lobby. */
export function GameOptions({ value, onChange }: { value: GameOptionsValue; onChange: (v: GameOptionsValue) => void }) {
  const setFeature = <K extends keyof FeatureFlags>(key: K, v: FeatureFlags[K]) =>
    onChange({ ...value, features: { ...value.features, [key]: v } });

  const setLanguages = (languages: DictLanguage[]) => {
    if (languages.length === 0) return; // always at least one
    const multi = languages.length > 1;
    onChange({ languages, features: multi ? value.features : { ...value.features, bilingualBonus: 0 } });
  };
  const japanese = value.languages.includes("ja");
  const allLatin = LATIN_LANGUAGES.every((l) => value.languages.includes(l));

  const toggle = (lang: DictLanguage) => {
    // Japanese uses its own tiles, so it never shares a bag with the others.
    if (lang === "ja") return setLanguages(japanese ? ["nl"] : ["ja"]);
    const current = japanese ? [] : value.languages;
    const next = current.includes(lang) ? current.filter((l) => l !== lang) : [...current, lang];
    setLanguages(LATIN_LANGUAGES.filter((l) => next.includes(l)));
  };

  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-1 font-display text-lg">Talen</legend>
        <p className="mb-2 text-xs text-cream/60">Vink één of meer talen aan: elk woord mag uit een van de gekozen talen komen.</p>
        <div className="grid grid-cols-3 gap-2">
          {[...LATIN_LANGUAGES, "ja" as const].map((id) => {
            const l = LANGUAGE_INFO[id];
            const on = value.languages.includes(id);
            return (
              <button
                key={id}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(id)}
                className={`relative rounded-2xl px-3 py-3 text-left transition ${on ? "bg-sun text-ink-950" : "bg-ink-700 hover:bg-ink-700/70"}`}
              >
                <span className="absolute top-2 right-3 text-sm" aria-hidden>
                  {on ? "☑" : "☐"}
                </span>
                <span className="block font-display font-semibold">
                  {l.flag} {l.label}
                </span>
                <span className="text-xs opacity-70">{l.hint}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setLanguages(allLatin ? ["nl"] : [...LATIN_LANGUAGES])}
            className={`rounded-2xl px-3 py-3 text-left transition ${allLatin ? "bg-mint text-ink-950" : "bg-ink-700 hover:bg-ink-700/70"}`}
          >
            <span className="block font-display font-semibold">🌍 Alle talen</span>
            <span className="text-xs opacity-70">{allLatin ? "Klik om terug te gaan" : "Alles behalve Japans"}</span>
          </button>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-display text-lg">Huisregels</legend>
        <Toggle
          label="Betwisten"
          hint="Geweigerd woord? Laat de groep stemmen. Eén per speler per spel."
          checked={value.features.disputes}
          onChange={(v) => setFeature("disputes", v)}
        />
        {value.features.disputes && (
          <Toggle
            label="Beurt kwijt bij verloren stemming"
            hint="Voorkomt eindeloos betwisten."
            checked={value.features.failedDisputePenalty === "lose-turn"}
            onChange={(v) => setFeature("failedDisputePenalty", v ? "lose-turn" : "none")}
          />
        )}
        <Toggle
          label="Brabbelboek"
          hint="Na het spel kiezen jullie één goedgekeurd woord dat voorgoed geldig blijft."
          checked={value.features.brabbelboek}
          onChange={(v) => setFeature("brabbelboek", v)}
        />
        {value.languages.length > 1 && (
          <Toggle
            label="Meertalige bonus (+10)"
            hint="Woorden uit twee verschillende talen in één zet."
            checked={value.features.bilingualBonus > 0}
            onChange={(v) => setFeature("bilingualBonus", v ? 10 : 0)}
          />
        )}
      </fieldset>
    </div>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-ink-700/60 px-4 py-3">
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="text-xs text-cream/60">{hint}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-[var(--sun)]" />
    </label>
  );
}
