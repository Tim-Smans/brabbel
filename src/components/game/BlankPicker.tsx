"use client";
import { TileFace } from "./Tile";

/** Choose the letter a blank tile represents. */
export function BlankPicker({ letters, onPick, onCancel }: { letters: string[]; onPick: (letter: string) => void; onCancel: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/70 backdrop-blur-sm" onClick={onCancel}>
      <div className="rounded-3xl bg-ink-800 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <p className="mb-4 font-display text-xl">Welke letter wordt je blanco steen?</p>
        <div className="grid grid-cols-7 gap-2" style={{ fontSize: 26 }}>
          {letters.map((l) => (
            <button key={l} onClick={() => onPick(l)} className="h-12 w-12 transition hover:-translate-y-0.5">
              <TileFace letter={l} points={0} isBlank />
            </button>
          ))}
        </div>
        <button onClick={onCancel} className="mt-4 text-sm text-cream/60 hover:text-coral">
          Annuleren
        </button>
      </div>
    </div>
  );
}
