import type { CSSProperties } from "react";
import { romajiFor } from "@/engine";

export interface TileFaceProps {
  letter: string | null;
  points: number;
  isBlank?: boolean;
  /** Tile placed this turn (not yet played). */
  pending?: boolean;
  /** Last move on the board. */
  recent?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** The visual of a tile. Size it with the parent's font-size: the tile is 1.6em square. */
export function TileFace({ letter, points, isBlank, pending, recent, selected, dimmed, className = "", style }: TileFaceProps) {
  const label = letter ?? "";
  // Japanese tiles: the romaji sits above the kana, like furigana.
  const romaji = romajiFor(letter);
  return (
    <span
      className={[
        "tile h-full w-full select-none transition-transform",
        pending ? "ring-2 ring-sun" : "",
        recent ? "ring-2 ring-mint/80" : "",
        selected ? "-translate-y-1.5 ring-2 ring-coral" : "",
        dimmed ? "opacity-40" : "",
        className,
      ].join(" ")}
      style={style}
    >
      {letter === null ? (
        // An unassigned blank (joker): a faint question mark.
        <span className="text-ink-900/20" aria-label="Joker">
          ?
        </span>
      ) : romaji ? (
        <>
          <span className={`tile-furigana ${isBlank ? "text-coral" : ""}`}>{romaji}</span>
          <span className={`tile-kana ${isBlank ? "text-coral" : ""}`}>{label}</span>
        </>
      ) : (
        <span
          className={isBlank ? "text-coral" : ""}
          style={{ fontSize: label.length > 1 ? "0.72em" : "1em", letterSpacing: label.length > 1 ? "-0.05em" : undefined }}
        >
          {label}
        </span>
      )}
      {!isBlank && letter !== null && <sub>{points}</sub>}
    </span>
  );
}
