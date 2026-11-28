"use client";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import type { Tile } from "@/engine";
import { TileFace } from "./Tile";

interface RackProps {
  /** Tiles still on the rack, in display order. */
  tiles: Tile[];
  rackSize: number;
  interactive: boolean;
  /** Exchange mode: clicking toggles selection. */
  selected?: Set<string>;
  /** Tile chosen for click-to-place. */
  armed?: string | null;
  onTileClick?: (tileId: string) => void;
}

/** The player's rack. Every slot is a drop target so tiles can be reordered or returned. */
export function Rack({ tiles, rackSize, interactive, selected, armed, onTileClick }: RackProps) {
  const slots = Math.max(rackSize, tiles.length);
  return (
    <div
      className="flex gap-[calc(var(--cell)*0.18)] rounded-2xl bg-ink-800/90 p-[calc(var(--cell)*0.25)] shadow-xl shadow-black/40 ring-1 ring-white/5"
      style={{ fontSize: "calc(var(--cell) * 0.8)" }}
    >
      {Array.from({ length: slots }, (_, i) => (
        <Slot key={i} index={i} interactive={interactive}>
          {tiles[i] && (
            <RackTile
              tile={tiles[i]}
              interactive={interactive}
              selected={selected?.has(tiles[i].id) || armed === tiles[i].id}
              onClick={onTileClick}
            />
          )}
        </Slot>
      ))}
    </div>
  );
}

function Slot({ index, interactive, children }: { index: number; interactive: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `slot:${index}`, disabled: !interactive });
  return (
    <div
      ref={setNodeRef}
      className={`rounded-[22%] ${isOver ? "bg-sun/30" : "bg-ink-900/70"}`}
      style={{ width: "calc(var(--cell) * 1.35)", height: "calc(var(--cell) * 1.35)" }}
    >
      {children}
    </div>
  );
}

function RackTile({
  tile,
  interactive,
  selected,
  onClick,
}: {
  tile: Tile;
  interactive: boolean;
  selected?: boolean;
  onClick?: (tileId: string) => void;
}) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: `tile:${tile.id}`,
    data: { tileId: tile.id, from: "rack" },
    disabled: !interactive,
  });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={() => interactive && onClick?.(tile.id)}
      className={`h-full w-full touch-none ${interactive ? "cursor-grab" : ""}`}
    >
      <TileFace letter={tile.letter} points={tile.points} isBlank={tile.letter === null} selected={selected} dimmed={isDragging} />
    </div>
  );
}
