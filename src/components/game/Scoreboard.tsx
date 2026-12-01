import type { GameView, MoveRecord } from "@/engine";
import { OnlineDot } from "@/components/social/liveStore";

export function Scoreboard({ view, names, showPresence = false }: { view: GameView; names: Record<string, string>; showPresence?: boolean }) {
  const current = view.players[view.currentPlayerIndex]?.id;
  return (
    <div className="rounded-3xl bg-ink-800/80 p-4 shadow-xl shadow-black/30 ring-1 ring-white/5">
      <ul className="flex flex-col gap-2">
        {view.players.map((p) => {
          const active = p.id === current && view.status !== "ended";
          return (
            <li
              key={p.id}
              className={`flex items-center justify-between rounded-2xl px-3 py-2 ${active ? "bg-sun/15 ring-1 ring-sun/60" : ""} ${p.resigned ? "opacity-60" : ""}`}
            >
              <span className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${active ? "bg-sun" : "bg-cream/20"}`} />
                <span className="font-display text-lg">{names[p.id] ?? p.id}</span>
                {showPresence && <OnlineDot userId={p.id} />}
                {p.resigned && <span className="text-xs text-cream/50">gestopt</span>}
                {view.winnerIds.includes(p.id) && <span title="Winnaar">👑</span>}
              </span>
              <span className="font-display text-2xl tabular-nums">{p.score}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-right text-xs text-cream/50">{view.bagCount} stenen in de zak</p>
    </div>
  );
}

export function describeMove(move: MoveRecord, names: Record<string, string>): string {
  const who = names[move.playerId] ?? move.playerId;
  switch (move.type) {
    case "play": {
      const words = move.words.map((w) => w.display).join(", ");
      const extra = [move.bonuses.bingo && "bingo!", move.bonuses.bilingual && "meertalig", move.disputed && "na stemming"]
        .filter(Boolean)
        .join(", ");
      return `${who} legde ${words} (+${move.score})${extra ? ` — ${extra}` : ""}`;
    }
    case "exchange":
      return `${who} ruilde ${move.count} ${move.count === 1 ? "steen" : "stenen"}`;
    case "pass":
      return move.reason === "timeout"
        ? `${who}: tijd voorbij`
        : move.reason === "failed-dispute"
          ? `${who} verloor de stemming`
          : `${who} paste`;
    case "resign":
      return `${who} gaf op`;
  }
}

export function MoveLog({ moves, names }: { moves: MoveRecord[]; names: Record<string, string> }) {
  if (moves.length === 0) return null;
  return (
    <div className="max-h-64 overflow-y-auto rounded-3xl bg-ink-800/60 p-4 text-sm ring-1 ring-white/5">
      <ol className="flex flex-col-reverse gap-1.5">
        {moves.map((m, i) => (
          <li key={i} className="text-cream/80">
            {describeMove(m, names)}
          </li>
        ))}
      </ol>
    </div>
  );
}
