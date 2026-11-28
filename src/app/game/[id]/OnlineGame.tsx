"use client";
import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { GameAction } from "@/engine";
import { GameTable, type DispatchResult } from "@/components/game/GameTable";
import { useWordCheck } from "@/components/game/useWordCheck";
import { ChatPanel } from "@/components/social/ChatPanel";
import { useRealtime, useRealtimePing } from "@/components/useRealtimePing";
import type { GamePlayerInfo, OnlineGameView } from "@/lib/types";
import { isBotId } from "@/engine";
import { botName } from "@/lib/bots";
import { botTurnAction, gameAction, getGameAction } from "../actions";

function RatingChanges({ players }: { players: GamePlayerInfo[] }) {
  const rated = players.filter((p) => p.ratingBefore !== null && p.ratingAfter !== null);
  if (rated.length === 0) return null;
  return (
    <div className="mt-4 rounded-2xl bg-ink-900/60 px-4 py-3 text-sm">
      <p className="mb-1 text-xs text-cream/50">Rating</p>
      {rated.map((p) => {
        const delta = Math.round(p.ratingAfter! - p.ratingBefore!);
        return (
          <p key={p.id} className="flex justify-between">
            <Link href={`/u/${p.username}`} className="hover:text-sun">
              {p.displayName}
            </Link>
            <span className="tabular-nums">
              {Math.round(p.ratingAfter!)}{" "}
              <span className={delta >= 0 ? "text-mint" : "text-coral"}>
                ({delta >= 0 ? "+" : ""}
                {delta})
              </span>
            </span>
          </p>
        );
      })}
    </div>
  );
}

/** The lobby chat continues during the game. */
function GameChat({ lobbyId, me, names, order }: { lobbyId: string; me: string; names: Record<string, string>; order: string[] }) {
  const [ping, setPing] = useState(0);
  useRealtime(`lobby:${lobbyId}`, { chat: () => setPing((n) => n + 1) });
  return <ChatPanel lobbyId={lobbyId} me={me} names={names} order={order} ping={ping} className="h-72" />;
}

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

  const names = useMemo(
    () => ({
      ...Object.fromEntries(game.view.players.filter((p) => isBotId(p.id)).map((p) => [p.id, botName(p.id)])),
      ...Object.fromEntries(game.players.map((p) => [p.id, p.displayName])),
    }),
    [game.players, game.view.players],
  );
  const isPlayer = game.view.players.some((p) => p.id === me);
  const resigned = game.view.players.some((p) => p.id === me && p.resigned);

  // Bots have no process of their own: after a short "thinking" pause, any
  // connected player asks the server to play the bot's turn. The server locks
  // the game, so several clients asking at once is harmless.
  const current = game.view.players[game.view.currentPlayerIndex]?.id;
  const botTurn = isPlayer && game.view.status === "playing" && Boolean(current && isBotId(current));
  const [botRetry, setBotRetry] = useState(0);
  const runBot = useEffectEvent(async () => {
    const result = await botTurnAction(initial.id).catch(() => null);
    if (result?.ok) accept(result.game);
    else {
      await refresh();
      setTimeout(() => setBotRetry((n) => n + 1), 3000);
    }
  });
  useEffect(() => {
    if (!botTurn) return;
    const t = setTimeout(() => void runBot(), 1200 + Math.random() * 800);
    return () => clearTimeout(t);
  }, [botTurn, game.version, botRetry]);

  return (
    <>
      {(!isPlayer || resigned) && game.view.status !== "ended" && (
        // Spectators and players who gave up are not locked in.
        <p className="pt-2 text-center text-sm text-cream/50">
          {resigned ? "Je hebt opgegeven en kijkt nu mee." : "Je kijkt mee als toeschouwer."}{" "}
          <Link href="/" className="text-sun hover:underline">
            Terug naar start
          </Link>
        </p>
      )}
      <GameTable
        view={game.view}
        viewerId={isPlayer ? me : null}
        names={names}
        dispatch={dispatch}
        words={words}
        canVoteFor={(id) => id === me}
        clockOffset={clockOffset}
        showPresence
        notifyTurn
        sidebarExtra={
          isPlayer && game.lobbyId ? <GameChat lobbyId={game.lobbyId} me={me} names={names} order={game.players.map((p) => p.id)} /> : null
        }
        endSummary={<RatingChanges players={game.players} />}
        endActions={
          <>
            <Link href="/" className="rounded-xl bg-sun px-3 py-2 font-display font-semibold text-ink-950 hover:brightness-110">
              Terug naar start
            </Link>
            <Link href={`/game/${game.id}/replay`} className="rounded-xl bg-ink-700 px-3 py-2 font-display font-semibold hover:bg-ink-700/70">
              Replay
            </Link>
          </>
        }
      />
    </>
  );
}
