"use client";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import {
  applyAction,
  BOT_LEVELS,
  createGame,
  DEFAULT_FEATURES,
  evaluatePlacement,
  isBotId,
  MAX_PLAYERS,
  MIN_PLAYERS,
  pendingBotVotes,
  viewForPlayer,
  voteLanguages,
  type BotLevel,
  type GameAction,
  type GameEvent,
  type GameState,
} from "@/engine";
import { GameOptions, Toggle, type GameOptionsValue } from "@/components/game/GameOptions";
import { Button, GameTable, type DispatchResult } from "@/components/game/GameTable";
import { useWordCheck } from "@/components/game/useWordCheck";
import { BOT_INFO, botName, newBotId } from "@/lib/bots";
import { localBotAction } from "../actions";

type Seat = { kind: "human"; name: string } | { kind: "bot"; level: BotLevel };

interface Running {
  state: GameState;
  names: Record<string, string>;
  handoff: boolean;
  key: number;
}

/** Practice game on one screen: humans take turns, bots play themselves. */
export function LocalGame({ defaultName }: { defaultName: string }) {
  const [seats, setSeats] = useState<Seat[]>([
    { kind: "human", name: defaultName },
    { kind: "bot", level: "normal" },
  ]);
  const [options, setOptions] = useState<GameOptionsValue>({ languages: ["nl"], features: DEFAULT_FEATURES });
  const [handoff, setHandoff] = useState(true);
  const [running, setRunning] = useState<Running | null>(null);

  if (running) {
    const { key, ...rest } = running;
    return <LocalRunner key={key} {...rest} onNewGame={() => setRunning(null)} />;
  }

  const humans = seats.filter((s) => s.kind === "human").length;

  const start = () => {
    const ids: string[] = [];
    const names: Record<string, string> = {};
    seats.forEach((seat, i) => {
      const id = seat.kind === "human" ? `p${i + 1}` : newBotId(seat.level, ids);
      ids.push(id);
      names[id] = seat.kind === "human" ? seat.name.trim() || `Speler ${i + 1}` : botName(id);
    });
    const state = createGame({
      playerIds: ids,
      settings: { languages: options.languages, features: options.features, turnSeconds: 0, disputeSeconds: 0 },
      seed: Math.floor(Math.random() * 2 ** 31),
      now: Date.now(),
    });
    setRunning({ state, names, handoff: handoff && humans > 1, key: Date.now() });
  };

  const update = (i: number, seat: Seat) => setSeats(seats.map((s, j) => (j === i ? seat : s)));

  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <div className="flex w-136 flex-col gap-6 rounded-3xl bg-ink-800/80 p-8 shadow-2xl ring-1 ring-white/5">
        <div>
          <h1 className="font-display text-3xl">Oefenspel</h1>
          <p className="text-sm text-cream/60">Speel tegen bots, of samen op één scherm.</p>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-display text-lg">Spelers</legend>
          {seats.map((seat, i) => (
            <div key={i} className="flex gap-2">
              {seat.kind === "human" ? (
                <input
                  value={seat.name}
                  onChange={(e) => update(i, { kind: "human", name: e.target.value })}
                  maxLength={20}
                  className="flex-1 rounded-xl bg-ink-900 px-3 py-2 outline-none ring-1 ring-white/10 focus:ring-sun"
                />
              ) : (
                <div className="flex flex-1 gap-1 rounded-xl bg-ink-900 p-1 ring-1 ring-white/10">
                  {BOT_LEVELS.map((level) => (
                    <button
                      key={level}
                      onClick={() => update(i, { kind: "bot", level })}
                      title={BOT_INFO[level].blurb}
                      className={`flex-1 rounded-lg px-2 py-1 text-sm transition ${seat.level === level ? "bg-sky/80 font-semibold text-ink-950" : "hover:bg-ink-700"}`}
                    >
                      🤖 {BOT_INFO[level].name}
                    </button>
                  ))}
                </div>
              )}
              {seats.length > MIN_PLAYERS && humans - (seat.kind === "human" ? 1 : 0) >= 1 && (
                <button onClick={() => setSeats(seats.filter((_, j) => j !== i))} className="px-2 text-cream/50 hover:text-coral" aria-label="Verwijder speler">
                  ✕
                </button>
              )}
            </div>
          ))}
          {seats.length < MAX_PLAYERS && (
            <div className="flex gap-4">
              <button onClick={() => setSeats([...seats, { kind: "human", name: `Speler ${seats.length + 1}` }])} className="text-sm text-sun hover:underline">
                + speler
              </button>
              <button onClick={() => setSeats([...seats, { kind: "bot", level: "normal" }])} className="text-sm text-sky hover:underline">
                + bot
              </button>
            </div>
          )}
        </fieldset>

        <GameOptions value={options} onChange={setOptions} />

        {humans > 1 && (
          <Toggle label="Rek verbergen tussen beurten" hint="Zodat je elkaars stenen niet ziet." checked={handoff} onChange={setHandoff} />
        )}

        <button onClick={start} className="rounded-2xl bg-sun py-3 font-display text-xl font-semibold text-ink-950 transition hover:brightness-110">
          Start!
        </button>
      </div>
    </div>
  );
}

function LocalRunner({ state: initial, names, handoff, onNewGame }: Omit<Running, "key"> & { onNewGame: () => void }) {
  const [state, setState] = useState(initial);
  const [brabbelboek, setBrabbelboek] = useState<Set<string>>(new Set());
  // Bots vote here too, so also look up the languages they consult.
  const words = useWordCheck(voteLanguages(initial.settings));

  // The rack on screen belongs to the current human, or the last human before a bot's turn.
  const viewerId = useMemo(() => {
    const n = state.players.length;
    for (let k = 0; k < n; k++) {
      const p = state.players[(state.currentPlayerIndex - k + n) % n];
      if (!isBotId(p.id)) return p.id;
    }
    return state.players[0].id;
  }, [state.players, state.currentPlayerIndex]);
  const view = useMemo(() => viewForPlayer(state, viewerId), [state, viewerId]);

  const dispatch = async (action: GameAction): Promise<DispatchResult> => {
    let lexicon = words.current();
    if (action.type === "play") {
      const player = state.players.find((p) => p.id === action.playerId);
      const evaluated = player && evaluatePlacement(state, player, action.placements);
      if (evaluated?.ok) lexicon = await words.ensure(evaluated.value.words.map((w) => w.key));
    }
    const ctx = { now: Date.now(), lexicon, brabbelboek };
    const first = applyAction(state, action, ctx);
    if (!first.ok) return first;
    let next = first.state;
    const events: GameEvent[] = [...first.events];

    // Bots vote right away when a dispute starts.
    if (next.status === "disputing" && next.dispute) {
      const voteLexicon = await words.ensure(next.dispute.words.map((w) => w.key));
      for (const vote of pendingBotVotes(next, { lexicon: voteLexicon })) {
        const r = applyAction(next, vote, { ...ctx, lexicon: voteLexicon });
        if (r.ok) {
          next = r.state;
          events.push(...r.events);
        }
      }
    }

    // Only the word chosen after the game goes into the (session) Brabbelboek.
    const chosen = events.flatMap((e) => (e.type === "brabbel-chosen" ? [e.word.key] : []));
    if (chosen.length) setBrabbelboek((b) => new Set([...b, ...chosen]));
    setState(next);
    return { ok: true, events };
  };

  // Let the bot think for a moment, then play.
  const playBot = useEffectEvent(async () => {
    const action = await localBotAction(state).catch(() => null);
    const botId = state.players[state.currentPlayerIndex].id;
    const pass: GameAction = { type: "pass", playerId: botId };
    const result = await dispatch(action ?? pass);
    // Safety net: never leave the game stuck on a bot's turn.
    if (action && (!result.ok || result.events.some((e) => e.type === "move-rejected"))) await dispatch(pass);
  });
  const botTurn = state.status === "playing" && isBotId(state.players[state.currentPlayerIndex].id);
  useEffect(() => {
    if (!botTurn) return;
    const t = setTimeout(() => void playBot(), 900);
    return () => clearTimeout(t);
  }, [botTurn, state.turn]);

  return (
    <GameTable
      view={view}
      viewerId={viewerId}
      names={names}
      dispatch={dispatch}
      words={words}
      canVoteFor={(id) => !isBotId(id)}
      handoff={handoff}
      brabbelboek={brabbelboek}
      endActions={
        <Button tone="primary" onClick={onNewGame}>
          Nieuw spel
        </Button>
      }
    />
  );
}
