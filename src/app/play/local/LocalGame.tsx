"use client";
import { useMemo, useState } from "react";
import {
  applyAction,
  createGame,
  DEFAULT_FEATURES,
  evaluatePlacement,
  MAX_PLAYERS,
  MIN_PLAYERS,
  viewForPlayer,
  type GameAction,
  type GameState,
} from "@/engine";
import { GameOptions, Toggle, type GameOptionsValue } from "@/components/game/GameOptions";
import { Button, GameTable, type DispatchResult } from "@/components/game/GameTable";
import { useWordCheck } from "@/components/game/useWordCheck";

interface Running {
  state: GameState;
  names: Record<string, string>;
  handoff: boolean;
  key: number;
}

/** Hot-seat game: everybody plays on this one screen. */
export function LocalGame({ defaultName }: { defaultName: string }) {
  const [names, setNames] = useState([defaultName, "Speler 2"]);
  const [options, setOptions] = useState<GameOptionsValue>({ language: "nl", features: DEFAULT_FEATURES });
  const [handoff, setHandoff] = useState(true);
  const [running, setRunning] = useState<Running | null>(null);

  if (running) {
    const { key, ...rest } = running;
    return <LocalRunner key={key} {...rest} onNewGame={() => setRunning(null)} />;
  }

  const start = () => {
    const playerIds = names.map((_, i) => `p${i + 1}`);
    const state = createGame({
      playerIds,
      settings: { language: options.language, features: options.features, turnSeconds: 0, disputeSeconds: 0 },
      seed: Math.floor(Math.random() * 2 ** 31),
      now: Date.now(),
    });
    setRunning({
      state,
      names: Object.fromEntries(playerIds.map((id, i) => [id, names[i].trim() || `Speler ${i + 1}`])),
      handoff,
      key: Date.now(),
    });
  };

  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <div className="flex w-136 flex-col gap-6 rounded-3xl bg-ink-800/80 p-8 shadow-2xl ring-1 ring-white/5">
        <div>
          <h1 className="font-display text-3xl">Oefenspel</h1>
          <p className="text-sm text-cream/60">Speel samen op één scherm.</p>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-display text-lg">Spelers</legend>
          {names.map((name, i) => (
            <div key={i} className="flex gap-2">
              <input
                value={name}
                onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
                maxLength={20}
                className="flex-1 rounded-xl bg-ink-900 px-3 py-2 outline-none ring-1 ring-white/10 focus:ring-sun"
              />
              {names.length > MIN_PLAYERS && (
                <button onClick={() => setNames(names.filter((_, j) => j !== i))} className="px-2 text-cream/50 hover:text-coral" aria-label="Verwijder speler">
                  ✕
                </button>
              )}
            </div>
          ))}
          {names.length < MAX_PLAYERS && (
            <button onClick={() => setNames([...names, `Speler ${names.length + 1}`])} className="self-start text-sm text-sun hover:underline">
              + speler toevoegen
            </button>
          )}
        </fieldset>

        <GameOptions value={options} onChange={setOptions} />

        <Toggle label="Rek verbergen tussen beurten" hint="Zodat je elkaars stenen niet ziet." checked={handoff} onChange={setHandoff} />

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
  const words = useWordCheck();

  // On one screen, the "viewer" is whoever's turn it is.
  const viewerId = state.players[state.currentPlayerIndex].id;
  const view = useMemo(() => viewForPlayer(state, viewerId), [state, viewerId]);

  const dispatch = async (action: GameAction): Promise<DispatchResult> => {
    let lexicon = words.current();
    if (action.type === "play") {
      const player = state.players.find((p) => p.id === action.playerId);
      const evaluated = player && evaluatePlacement(state, player, action.placements);
      if (evaluated?.ok) lexicon = await words.ensure(evaluated.value.words.map((w) => w.key));
    }
    const result = applyAction(state, action, { now: Date.now(), lexicon, brabbelboek });
    if (!result.ok) return result;
    const approved = result.events.flatMap((e) => (e.type === "dispute-resolved" && e.approved ? e.words.map((w) => w.key) : []));
    if (approved.length) setBrabbelboek((b) => new Set([...b, ...approved]));
    setState(result.state);
    return { ok: true, events: result.events };
  };

  return (
    <GameTable
      view={view}
      viewerId={viewerId}
      names={names}
      dispatch={dispatch}
      words={words}
      canVoteFor={() => true}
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
