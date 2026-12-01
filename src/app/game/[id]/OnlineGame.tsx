"use client";
import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { GameAction } from "@/engine";
import { GameTable, type DispatchResult } from "@/components/game/GameTable";
import { useWordCheck } from "@/components/game/useWordCheck";
import { ChatPanel } from "@/components/social/ChatPanel";
import { createPointerStore, PointerLayer } from "@/components/fun/PointerLayer";
import { useRealtime } from "@/components/useRealtimePing";
import type { ChatMessage, GamePlayerInfo, OnlineGameView } from "@/lib/types";
import { sfx } from "@/components/game/sound";
import { isBotId, languagesOf } from "@/engine";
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

const CHAT_OPEN_KEY = "brabbel:chatOpen";
const chatOpenListeners = new Set<() => void>();
function useChatOpen(): [boolean, (value: boolean) => void] {
  const open = useSyncExternalStore(
    (l) => {
      chatOpenListeners.add(l);
      return () => chatOpenListeners.delete(l);
    },
    () => window.localStorage.getItem(CHAT_OPEN_KEY) !== "0",
    () => true,
  );
  const set = (value: boolean) => {
    window.localStorage.setItem(CHAT_OPEN_KEY, value ? "1" : "0");
    for (const l of chatOpenListeners) l();
  };
  return [open, set];
}

/** The lobby chat continues during the game, in a collapsible panel left of the board. */
function GameChat({ lobbyId, me, names, order }: { lobbyId: string; me: string; names: Record<string, string>; order: string[] }) {
  const [ping, setPing] = useState(0);
  const [open, setOpen] = useChatOpen();
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState<{ id: number; userId: string; text: string } | null>(null);
  useRealtime(`lobby:${lobbyId}`, { chat: () => setPing((n) => n + 1) });

  const toggle = (value: boolean) => {
    setOpen(value);
    if (value) {
      setUnread(0);
      setToast(null);
    }
  };

  const onIncoming = (messages: ChatMessage[]) => {
    sfx.chat();
    if (open) return;
    setUnread((n) => n + messages.length);
    const last = messages.at(-1)!;
    setToast({ id: last.id, userId: last.userId, text: last.text });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="relative flex shrink-0 flex-col" style={{ height: "calc(100vh - 6rem)", maxHeight: "48rem" }}>
      {/* The panel stays mounted while collapsed, so new messages are still fetched and counted. */}
      <div className={open ? "flex h-full w-72 flex-col gap-2" : "hidden"}>
        <div className="flex items-center justify-between px-1">
          <span className="font-display text-sm text-cream/60">Chat</span>
          <button onClick={() => toggle(false)} className="rounded-lg px-2 text-cream/40 hover:bg-ink-800 hover:text-cream" title="Chat inklappen">
            «
          </button>
        </div>
        <ChatPanel
          lobbyId={lobbyId}
          me={me}
          names={names}
          order={order}
          ping={ping}
          className="min-h-0 flex-1"
          onIncoming={onIncoming}
          scrollKey={open}
        />
      </div>
      {!open && (
        <>
          <button
            onClick={() => toggle(true)}
            className="relative flex flex-col items-center gap-2 rounded-2xl bg-ink-800/80 px-2 py-4 ring-1 ring-white/5 transition hover:bg-ink-700"
            title="Chat openen"
          >
            <span className="text-lg">💬</span>
            <span className="font-display text-xs text-cream/60 [writing-mode:vertical-rl]">Chat</span>
            {unread > 0 && (
              <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-coral px-1 text-xs font-bold text-ink-950">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
          {toast && (
            <button
              key={toast.id}
              onClick={() => toggle(true)}
              className="absolute left-full top-0 z-30 ml-3 w-56 rounded-2xl bg-ink-700 px-3 py-2 text-left text-sm shadow-xl ring-1 ring-white/10"
            >
              <span className="block font-display font-semibold text-sun">{names[toast.userId] ?? "?"}</span>
              <span className="line-clamp-2 text-cream/90">{toast.text}</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}

export function OnlineGame({ initial, me }: { initial: OnlineGameView; me: string }) {
  const [game, setGame] = useState(initial);
  const [clockOffset, setClockOffset] = useState(() => initial.serverNow - Date.now());
  const versionRef = useRef(initial.version);
  const words = useWordCheck(languagesOf(initial.view.settings));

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

  // Where the current player is laying tiles right now: cells only, never letters.
  const [draft, setDraft] = useState<{ playerId: string; turn: number; cells: number[] } | null>(null);
  const myDraft = useRef<{ turn: number; cells: number[] } | null>(null);
  const [pointers] = useState(createPointerStore);

  const send = useRealtime(`game:${initial.id}`, {
    pointer: (payload) => pointers.receive(payload),
    "pointer-off": (payload) => pointers.remove(payload.playerId),
    update: (payload) => {
      if (typeof payload.version === "number" && payload.version <= versionRef.current) return;
      refresh();
    },
    draft: (payload) => {
      const { playerId, turn, cells } = payload;
      if (typeof playerId !== "string" || playerId === me || typeof turn !== "number" || !Array.isArray(cells)) return;
      setDraft({ playerId, turn, cells: cells.filter((c): c is number => Number.isInteger(c)).slice(0, 15) });
    },
    // Someone just opened the game: tell them where my tiles are.
    "draft-hello": () => {
      if (myDraft.current?.cells.length) send("draft", { playerId: me, ...myDraft.current });
    },
  });

  useEffect(() => {
    send("draft-hello", {});
  }, [send]);

  const onDraftChange = useCallback(
    (turn: number, cells: number[]) => {
      const prev = myDraft.current;
      if (prev && prev.turn === turn && prev.cells.join() === cells.join()) return;
      if (!prev && cells.length === 0) return;
      myDraft.current = { turn, cells };
      send("draft", { playerId: me, turn, cells });
    },
    [me, send],
  );

  const current = game.view.players[game.view.currentPlayerIndex]?.id;
  const opponentDraft = useMemo(() => {
    if (!draft || game.view.status !== "playing" || draft.playerId !== current || draft.turn !== game.view.turn) return undefined;
    return new Set(draft.cells.filter((c) => !game.view.board[c]));
  }, [draft, current, game.view.status, game.view.turn, game.view.board]);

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

  const gameRunning = game.view.status === "playing" || game.view.status === "disputing";

  return (
    <>
      <PointerLayer
        store={pointers}
        me={me}
        names={names}
        currentPlayerId={gameRunning ? current : undefined}
        canPoint={isPlayer && gameRunning && current !== me}
        send={send}
      />
      {(!isPlayer || resigned) && game.view.status !== "ended" && (
        // Spectators and players who gave up are not locked in.
        <p className="pt-2 text-center text-sm text-cream/50">
          {resigned ? "Je bent gestopt; je score telt nog mee. Je kijkt nu mee." : "Je kijkt mee als toeschouwer."}{" "}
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
        opponentDraft={opponentDraft}
        onDraftChange={isPlayer ? onDraftChange : undefined}
        leftPanel={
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
