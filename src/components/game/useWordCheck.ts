"use client";
import { useCallback, useRef, useState } from "react";
import type { DictLanguage, Lexicon } from "@/engine";
import { lookupWords, type WordLookup } from "@/app/play/actions";

function lexiconFrom(cache: WordLookup): Lexicon {
  return { has: (lang, key) => cache[key]?.[lang] ?? false };
}

/**
 * Client-side cache in front of the lookupWords server action. The engine
 * needs a synchronous Lexicon, so callers first `ensure` the keys they need.
 * `languages` are the word lists to check (the game's, plus those used for votes).
 */
export function useWordCheck(languages: DictLanguage[]) {
  const langKey = languages.join(",");
  const ref = useRef<WordLookup>({});
  const [known, setKnown] = useState<WordLookup>({});

  const ensure = useCallback(async (keys: string[]): Promise<Lexicon> => {
    const missing = [...new Set(keys)].filter((k) => !(k in ref.current));
    if (missing.length > 0) {
      const found = await lookupWords(missing, langKey.split(",") as DictLanguage[]);
      ref.current = { ...ref.current, ...found };
      setKnown(ref.current);
    }
    return lexiconFrom(ref.current);
  }, [langKey]);

  /** Lexicon over everything looked up so far (for use in event handlers). */
  const current = useCallback(() => lexiconFrom(ref.current), []);

  return { known, ensure, current };
}
