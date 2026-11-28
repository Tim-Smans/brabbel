"use client";
import { useCallback, useRef, useState } from "react";
import type { Lexicon } from "@/engine";
import { lookupWords, type WordLookup } from "@/app/play/actions";

function lexiconFrom(cache: WordLookup): Lexicon {
  return { has: (lang, key) => cache[key]?.[lang] ?? false };
}

/**
 * Client-side cache in front of the lookupWords server action. The engine
 * needs a synchronous Lexicon, so callers first `ensure` the keys they need.
 */
export function useWordCheck() {
  const ref = useRef<WordLookup>({});
  const [known, setKnown] = useState<WordLookup>({});

  const ensure = useCallback(async (keys: string[]): Promise<Lexicon> => {
    const missing = [...new Set(keys)].filter((k) => !(k in ref.current));
    if (missing.length > 0) {
      const found = await lookupWords(missing);
      ref.current = { ...ref.current, ...found };
      setKnown(ref.current);
    }
    return lexiconFrom(ref.current);
  }, []);

  /** Lexicon over everything looked up so far (for use in event handlers). */
  const current = useCallback(() => lexiconFrom(ref.current), []);

  return { known, ensure, current };
}
