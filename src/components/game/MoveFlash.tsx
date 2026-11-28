"use client";
import type { MoveRecord } from "@/engine";
import { describeMove } from "./Scoreboard";

const CONFETTI = ["#ffc93c", "#ff6b5a", "#4fd1a5", "#6aa8ff", "#fff4dc"];

/**
 * Banner for the latest move, and a celebration for a bingo. The parent keys it
 * per move, so the CSS animation runs once and then fades out by itself.
 */
export function MoveFlash({ move, names }: { move: MoveRecord; names: Record<string, string> }) {
  const bingo = move.type === "play" && move.bonuses.bingo > 0;
  return (
    <div className="pointer-events-none fixed inset-0 z-30">
      <div className="animate-banner absolute top-6 left-1/2 rounded-2xl bg-ink-700/95 px-5 py-2.5 font-display text-lg shadow-2xl ring-1 ring-sun/40">
        {describeMove(move, names)}
      </div>
      {bingo && (
        <>
          <div className="animate-bingo absolute top-1/2 left-1/2 text-center">
            <p className="font-display text-8xl font-bold text-sun drop-shadow-[0_6px_0_rgba(0,0,0,0.35)]">BINGO!</p>
            <p className="font-display text-3xl">+{move.score}</p>
          </div>
          <div className="absolute top-1/2 left-1/2">
            {Array.from({ length: 36 }, (_, i) => {
              // Deterministic spread, so renders are pure.
              const angle = (i / 36) * Math.PI * 2;
              const distance = 180 + ((i * 53) % 160);
              return (
                <span
                  key={i}
                  className="confetti absolute h-3 w-2 rounded-sm"
                  style={
                    {
                      background: CONFETTI[i % CONFETTI.length],
                      animationDelay: `${(i % 6) * 40}ms`,
                      "--dx": `${Math.cos(angle) * distance}px`,
                      "--dy": `${Math.sin(angle) * distance + 120}px`,
                      "--spin": `${(i % 2 ? 1 : -1) * (360 + i * 20)}deg`,
                    } as React.CSSProperties
                  }
                />
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
