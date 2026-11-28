"use client";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import type { BoardLayout, BoardTile, Premium, Tile } from "@/engine";
import { TileFace } from "./Tile";

export interface PendingTile {
  tile: Tile;
  blankLetter?: string;
}

const PREMIUM_STYLE: Record<Premium, { className: string; label: string }> = {
  TW: { className: "bg-coral/85 text-ink-950", label: "3×W" },
  DW: { className: "bg-sun/75 text-ink-950", label: "2×W" },
  TL: { className: "bg-sky/75 text-ink-950", label: "3×L" },
  DL: { className: "bg-mint/60 text-ink-950", label: "2×L" },
};

interface BoardProps {
  layout: BoardLayout;
  board: (BoardTile | null)[];
  /** cell index -> tile placed this turn */
  pending: Map<number, PendingTile>;
  recent: Set<number>;
  /** Cells of the words the latest play formed; they glow once. */
  wordFlash?: Set<number>;
  /** Changes per move, so the glow restarts even on cells that were already lit. */
  flashKey?: number;
  /** cell index -> tile shown read-only, e.g. the play under dispute */
  ghost?: Map<number, { letter: string; points: number; isBlank: boolean }>;
  /** Cells where another player is laying tiles right now; shown face down. */
  hidden?: Set<number>;
  interactive: boolean;
  onCellClick?: (index: number) => void;
}

/** The board. Size is driven by the CSS variable --board on a parent (defaults to min(80vh, 760px)). */
export function Board({ layout, board, pending, recent, wordFlash, flashKey, ghost, hidden, interactive, onCellClick }: BoardProps) {
  return (
    <div
      data-board
      className="grid rounded-[1.4rem] bg-ink-900 p-[calc(var(--cell)*0.25)] shadow-2xl shadow-black/50 ring-1 ring-white/5"
      style={{
        gridTemplateColumns: `repeat(${layout.size}, var(--cell))`,
        gridAutoRows: "var(--cell)",
        gap: "calc(var(--cell) * 0.06)",
      }}
    >
      {layout.premiums.map((premium, index) => (
        <Cell
          key={index}
          index={index}
          premium={premium}
          isStart={index === layout.start.row * layout.size + layout.start.col}
          placed={board[index]}
          pending={pending.get(index)}
          ghost={ghost?.get(index)}
          hidden={hidden?.has(index) ?? false}
          recent={recent.has(index)}
          flashKey={wordFlash?.has(index) ? flashKey ?? 0 : undefined}
          interactive={interactive}
          onClick={onCellClick}
        />
      ))}
    </div>
  );
}

function Cell({
  index,
  premium,
  isStart,
  placed,
  pending,
  ghost,
  hidden,
  recent,
  flashKey,
  interactive,
  onClick,
}: {
  index: number;
  premium: Premium | null;
  isStart: boolean;
  placed: BoardTile | null;
  pending?: PendingTile;
  ghost?: { letter: string; points: number; isBlank: boolean };
  hidden: boolean;
  recent: boolean;
  flashKey?: number;
  interactive: boolean;
  onClick?: (index: number) => void;
}) {
  const empty = !placed && !pending;
  const { setNodeRef, isOver } = useDroppable({ id: `cell:${index}`, disabled: !interactive || !empty });
  const style = premium ? PREMIUM_STYLE[premium] : null;

  return (
    <div
      ref={setNodeRef}
      onClick={() => interactive && onClick?.(index)}
      className={[
        "relative flex items-center justify-center rounded-[22%] font-display",
        placed || pending || (hidden && !ghost) ? "" : style ? style.className : "bg-ink-800",
        isOver ? "ring-2 ring-sun" : "",
        interactive && empty ? "cursor-pointer hover:brightness-125" : "",
      ].join(" ")}
      style={{ fontSize: "calc(var(--cell) * 0.56)" }}
    >
      {placed ? (
        <TileFace letter={placed.letter} points={placed.points} isBlank={placed.isBlank} recent={recent} className={recent ? "animate-pop" : ""} />
      ) : pending ? (
        <PendingOnBoard tileId={pending.tile.id} pending={pending} interactive={interactive} />
      ) : ghost ? (
        <TileFace letter={ghost.letter} points={ghost.points} isBlank={ghost.isBlank} className="opacity-70 ring-2 ring-coral" />
      ) : hidden ? (
        // Another player's tile in progress: we see where, not what.
        <span className="tile h-full w-full animate-pulse opacity-60 ring-2 ring-sky" aria-label="Steen van tegenstander" />
      ) : (
        style && (
          <span className="pointer-events-none text-center leading-none font-semibold" style={{ fontSize: "calc(var(--cell) * 0.24)" }}>
            {isStart ? <span style={{ fontSize: "calc(var(--cell) * 0.5)" }}>★</span> : style.label}
          </span>
        )
      )}
      {placed && flashKey !== undefined && (
        <span key={flashKey} className="animate-word-flash pointer-events-none absolute inset-0 rounded-[22%]" aria-hidden />
      )}
    </div>
  );
}

function PendingOnBoard({ tileId, pending, interactive }: { tileId: string; pending: PendingTile; interactive: boolean }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: `tile:${tileId}`,
    data: { tileId, from: "board" },
    disabled: !interactive,
  });
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className="h-full w-full cursor-grab touch-none">
      <TileFace
        letter={pending.tile.letter ?? pending.blankLetter ?? null}
        points={pending.tile.points}
        isBlank={pending.tile.letter === null}
        pending
        dimmed={isDragging}
        className="animate-pop"
      />
    </div>
  );
}
