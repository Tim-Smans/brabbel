"use client";
import { DndContext } from "@dnd-kit/core";
import { useEffect, useMemo, useState } from "react";
import { getLayout, type Board as BoardCells, type MoveRecord } from "@/engine";
import { Board } from "@/components/game/Board";
import { describeMove } from "@/components/game/Scoreboard";

interface Props {
  layoutId: string;
  finalBoard: BoardCells;
  moves: MoveRecord[];
  players: { id: string; name: string; finalScore: number }[];
}

const EMPTY = new Map();

/** Step through a finished game move by move. */
export function Replay({ layoutId, finalBoard, moves, players }: Props) {
  const layout = getLayout(layoutId);
  const [step, setStep] = useState(moves.length);
  const [playing, setPlaying] = useState(false);

  // Where every tile ended up, so each play can be re-laid from its tile ids.
  const cellOfTile = useMemo(() => {
    const map = new Map<string, number>();
    finalBoard.forEach((cell, index) => cell && map.set(cell.tileId, index));
    return map;
  }, [finalBoard]);

  const board = useMemo(() => {
    const cells: BoardCells = new Array(finalBoard.length).fill(null);
    for (const m of moves.slice(0, step)) {
      if (m.type !== "play") continue;
      for (const p of m.placements) {
        const index = cellOfTile.get(p.tileId);
        if (index !== undefined) cells[index] = finalBoard[index];
      }
    }
    return cells;
  }, [moves, step, finalBoard, cellOfTile]);

  const current = step > 0 ? moves[step - 1] : null;
  const recent = useMemo(
    () => new Set(current?.type === "play" ? current.placements.map((p) => cellOfTile.get(p.tileId)!).filter((i) => i !== undefined) : []),
    [current, cellOfTile],
  );

  const scores = useMemo(() => {
    if (step === moves.length) return Object.fromEntries(players.map((p) => [p.id, p.finalScore]));
    const s: Record<string, number> = Object.fromEntries(players.map((p) => [p.id, 0]));
    for (const m of moves.slice(0, step)) if (m.type === "play") s[m.playerId] += m.score;
    return s;
  }, [moves, step, players]);

  // Autoplay stops by itself at the last move.
  const atEnd = step >= moves.length;
  const isPlaying = playing && !atEnd;
  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => setStep((s) => Math.min(moves.length, s + 1)), 1200);
    return () => clearInterval(id);
  }, [isPlaying, moves.length]);

  const names = Object.fromEntries(players.map((p) => [p.id, p.name]));

  return (
    <DndContext>
      <div className="flex flex-1 items-start justify-center gap-8 p-6" style={{ ["--cell" as string]: "min(calc((100vh - 10rem) / 15.6), 46px)" }}>
        <Board layout={layout} board={board} pending={EMPTY} recent={recent} interactive={false} />

        <aside className="flex w-80 flex-col gap-4">
          <div className="rounded-3xl bg-ink-800/80 p-4 ring-1 ring-white/5">
            <ul className="flex flex-col gap-2">
              {players.map((p) => (
                <li
                  key={p.id}
                  className={`flex justify-between rounded-2xl px-3 py-2 ${current?.playerId === p.id ? "bg-sun/15 ring-1 ring-sun/60" : ""}`}
                >
                  <span className="font-display text-lg">{p.name}</span>
                  <span className="font-display text-2xl tabular-nums">{scores[p.id]}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl bg-ink-800/80 p-4 ring-1 ring-white/5">
            <p className="mb-1 text-xs text-cream/50">
              Zet {step} van {moves.length}
            </p>
            <p className="min-h-12 font-display">{current ? describeMove(current, names) : "Leeg bord"}</p>
            <input
              type="range"
              min={0}
              max={moves.length}
              value={step}
              onChange={(e) => {
                setPlaying(false);
                setStep(Number(e.target.value));
              }}
              className="mt-3 w-full accent-sun"
            />
            <div className="mt-3 grid grid-cols-5 gap-2">
              <Ctrl onClick={() => setStep(0)} label="Begin">⏮</Ctrl>
              <Ctrl onClick={() => setStep((s) => Math.max(0, s - 1))} label="Vorige">◀</Ctrl>
              <Ctrl
                onClick={() => {
                  if (isPlaying) return setPlaying(false);
                  if (atEnd) setStep(0);
                  setPlaying(true);
                }}
                label={isPlaying ? "Pauze" : "Afspelen"}
                primary
              >
                {isPlaying ? "⏸" : "▶"}
              </Ctrl>
              <Ctrl onClick={() => setStep((s) => Math.min(moves.length, s + 1))} label="Volgende">▶|</Ctrl>
              <Ctrl onClick={() => setStep(moves.length)} label="Einde">⏭</Ctrl>
            </div>
          </div>
        </aside>
      </div>
    </DndContext>
  );
}

function Ctrl({ children, onClick, label, primary }: { children: React.ReactNode; onClick: () => void; label: string; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`rounded-xl py-2 font-display font-semibold transition ${primary ? "bg-sun text-ink-950 hover:brightness-110" : "bg-ink-700 hover:bg-ink-700/70"}`}
    >
      {children}
    </button>
  );
}
