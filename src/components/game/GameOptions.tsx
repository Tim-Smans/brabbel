"use client";
import type { FeatureFlags, Language } from "@/engine";

export interface GameOptionsValue {
  language: Language;
  features: FeatureFlags;
}

const LANGUAGES: { id: Language; label: string; hint: string }[] = [
  { id: "nl", label: "🇳🇱 Nederlands", hint: "Met de IJ-steen" },
  { id: "en", label: "🇬🇧 English", hint: "Engelse stenen" },
  { id: "mix", label: "🔀 Mix", hint: "Elk woord NL óf EN" },
];

/** Language and house rules. Shared by the local setup and (later) the lobby. */
export function GameOptions({ value, onChange }: { value: GameOptionsValue; onChange: (v: GameOptionsValue) => void }) {
  const setFeature = <K extends keyof FeatureFlags>(key: K, v: FeatureFlags[K]) =>
    onChange({ ...value, features: { ...value.features, [key]: v } });

  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 font-display text-lg">Taal</legend>
        <div className="grid grid-cols-3 gap-2">
          {LANGUAGES.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => onChange({ ...value, language: l.id })}
              className={`rounded-2xl px-3 py-3 text-left transition ${
                value.language === l.id ? "bg-sun text-ink-950" : "bg-ink-700 hover:bg-ink-700/70"
              }`}
            >
              <span className="block font-display font-semibold">{l.label}</span>
              <span className="text-xs opacity-70">{l.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-display text-lg">Huisregels</legend>
        <Toggle
          label="Betwisten"
          hint="Geweigerd woord? Laat de groep stemmen."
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
          hint="Goedgekeurde woorden blijven geldig."
          checked={value.features.brabbelboek}
          onChange={(v) => setFeature("brabbelboek", v)}
        />
        {value.language === "mix" && (
          <Toggle
            label="Tweetalige bonus (+10)"
            hint="Een NL- én een EN-woord in één zet."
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
