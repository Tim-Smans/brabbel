"use client";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import type { GameAction } from "@/engine";
import { GameTable, type DispatchResult } from "@/components/game/GameTable";
import { useWordCheck } from "@/components/game/useWordCheck";
import { useRealtimePing } from "@/components/useRealtimePing";
import type { OnlineGameView } from "@/lib/types";
import { gameAction, getGameAction } from "../actions";

export function OnlineGame({ initial, me }: { initial: OnlineGameView; me: string }) {
  const [game, setGame] = useState(initial);
  const [clockOffset, setClockOffset] = useState(() => initial.serverNow - Date.now());
  const versionRef = useRef(initial.version);
  const words = useWordCheck();

  /** Only ever move forward: a slow response must not overwrite a newer state. */
  const accept = useCallback((next: OnlineGameView) => {
    if (next.version < versionRef.current) return;
    versionRef.current = next.version;
    setGame(next);
    setClockOffset(next.serverNow - Date.now());
  }, []);

  const refresh = useCallback(async () => {
    const next = await getGameAction(initial.id);
    if (next) accept(next);
  }, [initial.id, accept]);

  useRealtimePing(`game:${initial.id}`, (payload) => {
    if (typeof payload.version === "number" && payload.version <= versionRef.current) return;
    refresh();
  });

  const dispatch = async (action: GameAction): Promise<DispatchResult> => {
    const result = await gameAction(initial.id, action);
    if (!result.ok) {
      // Someone else may have moved first; get the latest state.
      refresh();
      return result;
    }
    accept(result.game);
    return { ok: true, events: result.events };
  };

  const names = useMemo(() => Object.fromEntries(game.players.map((p) => [p.id, p.displayName])), [game.players]);
  const isPlayer = game.view.players.some((p) => p.id === me);

  return (
    <>
      {!isPlayer && <p className="pt-2 text-center text-sm text-cream/50">Je kijkt mee als toeschouwer.</p>}
      <GameTable
        view={game.view}
        viewerId={isPlayer ? me : null}
        names={names}
        dispatch={dispatch}
        words={words}
        canVoteFor={(id) => id === me}
        clockOffset={clockOffset}
        endActions={
          <Link href="/" className="rounded-xl bg-sun px-3 py-2 font-display font-semibold text-ink-950 hover:brightness-110">
            Terug naar start
          </Link>
        }
      />
    </>
  );
}
