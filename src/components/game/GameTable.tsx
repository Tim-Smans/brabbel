"use client";
import { DndContext, DragOverlay, PointerSensor, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  alphabetFor,
  candidateKeys,
  evaluatePlacement,
  hasUsedDispute,
  getLayout,
  languagesOf,
  standings,
  type DictLanguage,
  type GameAction,
  type GameError,
  type GameEvent,
  type GameView,
  type Placement,
  type Tile,
} from "@/engine";
import { BlankPicker } from "./BlankPicker";
import { Board, type PendingTile } from "./Board";
import { Rack } from "./Rack";
import { MoveLog, Scoreboard } from "./Scoreboard";
import { MoveFlash } from "./MoveFlash";
import { FlowColumns } from "./FlowColumns";
import { sfx, startMusic } from "./sound";
import { TileFace } from "./Tile";
import type { useWordCheck } from "./useWordCheck";

export type DispatchResult = { ok: true; events: GameEvent[] } | { ok: false; error: GameError };

export interface GameTableProps {
  view: GameView;
  /** Whose rack is shown and who acts. Null for spectators. */
  viewerId: string | null;
  names: Record<string, string>;
  dispatch: (action: GameAction) => Promise<DispatchResult>;
  words: ReturnType<typeof useWordCheck>;
  /** Local: everyone votes on this screen. Online: only the viewer. */
  canVoteFor: (playerId: string) => boolean;
  /** Hide the rack until the player clicks (hot-seat). */
  handoff?: boolean;
  /** serverNow - Date.now(), to show timers in server time. */
  clockOffset?: number;
  /** Extra buttons on the end screen. */
  endActions?: ReactNode;
  /** Extra content on the end screen, above the buttons (e.g. rating changes). */
  endSummary?: ReactNode;
  /** Brabbelboek words to show (local sessions). */
  brabbelboek?: Set<string>;
  /** Show online dots next to players (online games). */
  showPresence?: boolean;
  /** Extra content at the bottom of the sidebar. */
  sidebarExtra?: ReactNode;
  /** Content left of the board, e.g. the chat. */
  leftPanel?: ReactNode;
  /** Online: chime and a tab title when it becomes your turn. */
  notifyTurn?: boolean;
  /** Online: cells where the current (other) player has tiles down this turn, letters hidden. */
  opponentDraft?: Set<number>;
  /** Online: called with the cells of the viewer's own tiles on the board this turn. */
  onDraftChange?: (turn: number, cells: number[]) => void;
}

type Notice = { tone: "info" | "error" | "good"; text: string } | null;

export function GameTable({
  view,
  viewerId,
  names,
  dispatch,
  words,
  canVoteFor,
  handoff = false,
  clockOffset = 0,
  endActions,
  endSummary,
  brabbelboek,
  showPresence = false,
  sidebarExtra,
  leftPanel,
  notifyTurn = false,
  opponentDraft,
  onDraftChange,
}: GameTableProps) {
  const [pendingState, setPendingState] = useState<{ turn: number; map: Map<string, { index: number; blankLetter?: string }> }>({
    turn: view.turn,
    map: new Map(),
  });
  const [rackOrder, setRackOrder] = useState<Record<string, string[]>>({});
  const [armed, setArmed] = useState<string | null>(null);
  const [exchange, setExchange] = useState<Set<string> | null>(null);
  const [blankPrompt, setBlankPrompt] = useState<{ tileId: string; index: number } | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [revealedFor, setRevealedFor] = useState<string | null>(null);
  const [dragging, setDragging] = useState<Tile | null>(null);
  const [showEnd, setShowEnd] = useState(true);
  const [busy, setBusy] = useState(false);

  const layout = getLayout(view.settings.layoutId);
  const me = view.players.find((p) => p.id === viewerId) ?? null;
  // Words the group approved earlier in this game count for everyone.
  const approvedKeys = useMemo(() => candidateKeys(view), [view]);
  const myRack = useMemo(() => me?.rack ?? [], [me]);
  const current = view.players[view.currentPlayerIndex];
  const playing = view.status === "playing";
  const isMyTurn = playing && current?.id === viewerId;
  const revealed = !handoff || revealedFor === viewerId;
  const canAct = isMyTurn && revealed && !busy;
  // Laying tiles out is allowed any time during play (to prepare a move and
  // check words); actually playing them waits for your turn. Not in hot-seat,
  // where the screen belongs to whoever's turn it is.
  const canArrange = playing && Boolean(me) && !me?.resigned && revealed && !busy && (isMyTurn || !handoff);

  // Hot-seat: pending tiles belong to one turn. Online they survive turns
  // (you prepare during others' turns); tiles whose cell got taken or that left
  // the rack drop out.
  const keepAcrossTurns = !handoff;
  const rawPending = keepAcrossTurns || pendingState.turn === view.turn ? pendingState.map : EMPTY;
  const pending = useMemo(() => {
    const rackIds = new Set(myRack.map((t) => t.id));
    const valid = [...rawPending].filter(([tileId, p]) => rackIds.has(tileId) && !view.board[p.index]);
    return valid.length === rawPending.size ? rawPending : new Map(valid);
  }, [rawPending, myRack, view.board]);
  const setPending = (update: (m: Map<string, { index: number; blankLetter?: string }>) => Map<string, { index: number; blankLetter?: string }>) =>
    setPendingState((s) => ({ turn: view.turn, map: update(keepAcrossTurns || s.turn === view.turn ? s.map : new Map()) }));

  // --- derived -------------------------------------------------------------

  const placements: Placement[] = useMemo(
    () =>
      [...pending].map(([tileId, p]) => ({
        tileId,
        row: Math.floor(p.index / layout.size),
        col: p.index % layout.size,
        ...(p.blankLetter ? { blankLetter: p.blankLetter } : {}),
      })),
    [pending, layout.size],
  );

  const rackTiles = useMemo(() => {
    const order = (viewerId && rackOrder[viewerId]) || [];
    const byId = new Map(myRack.map((t) => [t.id, t]));
    const ids = [...order.filter((id) => byId.has(id)), ...myRack.map((t) => t.id).filter((id) => !order.includes(id))];
    return ids.filter((id) => !pending.has(id)).map((id) => byId.get(id)!);
  }, [rackOrder, viewerId, myRack, pending]);

  const pendingByCell = useMemo(() => {
    const map = new Map<number, PendingTile>();
    for (const [tileId, p] of pending) {
      const tile = myRack.find((t) => t.id === tileId);
      if (tile) map.set(p.index, { tile, blankLetter: p.blankLetter });
    }
    return map;
  }, [pending, myRack]);

  // Let the others see where (not what) I'm laying.
  const draftCells = isMyTurn ? [...pending.values()].map((p) => p.index).sort((a, b) => a - b).join(",") : "";
  useEffect(() => {
    onDraftChange?.(view.turn, draftCells ? draftCells.split(",").map(Number) : []);
  }, [draftCells, view.turn, onDraftChange]);

  const recent = useMemo(() => {
    const last = view.moves.findLast((m) => m.type === "play");
    return new Set(last && last.type === "play" ? last.placements.map((p) => p.row * layout.size + p.col) : []);
  }, [view.moves, layout.size]);

  // --- sound, banner and "your turn" -----------------------------------------

  // The song plays on repeat while the game is on screen.
  useEffect(() => startMusic(), []);
  // Moves made before this page opened don't get a banner.
  const [initialMoves] = useState(view.moves.length);
  const lastMove = view.moves.length > initialMoves ? view.moves.at(-1) : undefined;

  // Briefly light up every word the latest play formed, also the tiles that were already there.
  const wordFlash = useMemo(() => {
    if (lastMove?.type !== "play") return EMPTY_SET;
    return wordCellsOf(view.board, layout.size, lastMove.placements);
  }, [lastMove, view.board, layout.size]);

  const evaluation = useMemo(
    () => (placements.length > 0 && playing && me ? evaluatePlacement(view, { id: me.id, rack: myRack }, placements) : null),
    [placements, playing, view, me, myRack],
  );

  const previewKeyString = evaluation?.ok ? evaluation.value.words.map((w) => w.key).join(",") : "";
  const { ensure } = words;
  useEffect(() => {
    if (previewKeyString) ensure(previewKeyString.split(",")).catch(() => {});
  }, [previewKeyString, ensure]);

  const seenMoves = useRef(view.moves.length);
  useEffect(() => {
    if (view.moves.length <= seenMoves.current) {
      seenMoves.current = view.moves.length;
      return;
    }
    seenMoves.current = view.moves.length;
    const last = view.moves.at(-1);
    if (last?.type === "play") {
      if (last.bonuses.bingo > 0) sfx.bingo();
      else sfx.play();
    }
  }, [view.moves]);

  const wasMyTurn = useRef(isMyTurn);
  useEffect(() => {
    if (notifyTurn && isMyTurn && !wasMyTurn.current) sfx.yourTurn();
    wasMyTurn.current = isMyTurn;
  }, [isMyTurn, notifyTurn]);

  useEffect(() => {
    if (!notifyTurn) return;
    document.title = isMyTurn ? "● Jouw beurt! — Brabbel" : "Brabbel";
    return () => {
      document.title = "Brabbel";
    };
  }, [isMyTurn, notifyTurn]);

  // --- actions -------------------------------------------------------------

  const run = async (action: GameAction, opts: { silent?: boolean } = {}) => {
    setBusy(true);
    let result: DispatchResult;
    try {
      result = await dispatch(action);
    } catch {
      result = { ok: false, error: { code: "network", message: "Geen verbinding met de server." } };
    }
    setBusy(false);
    if (!result.ok) {
      if (!opts.silent) setNotice({ tone: "error", text: result.error.message });
      return;
    }
    let text: Notice = null;
    for (const e of result.events) {
      if (e.type === "move-rejected") {
        sfx.reject();
        text = { tone: "error", text: `${e.invalidWords.map((w) => w.display).join(", ")} staat niet in het woordenboek.` };
      } else if (e.type === "move-played") {
        setPendingState({ turn: -1, map: new Map() });
        setArmed(null);
        setExchange(null);
      } else if (e.type === "dispute-started") {
        text = { tone: "info", text: "Stemming! Mag dit woord toch?" };
      } else if (e.type === "dispute-resolved") {
        text = e.approved
          ? {
              tone: "good",
              text: `${e.words.map((w) => w.display).join(", ")} is goedgekeurd! Na het spel kiezen jullie welk woord het Brabbelboek in gaat.`,
            }
          : { tone: "error", text: "Afgewezen door de groep." };
      } else if (e.type === "brabbel-vote-started" && e.round === 2) {
        text = { tone: "info", text: "Gelijkspel! Nog één keer stemmen, alleen tussen de koplopers." };
      } else if (e.type === "brabbel-chosen") {
        text = { tone: "good", text: `📖 ${e.word.display} gaat het Brabbelboek in${e.byLot ? " (door loting)" : ""}!` };
      }
    }
    if (!opts.silent || text) setNotice(text);
  };

  const play = () => {
    if (!evaluation || !viewerId) return;
    if (!evaluation.ok) return setNotice({ tone: "error", text: evaluation.error.message });
    run({ type: "play", playerId: viewerId, placements });
  };

  const recall = () => {
    setPending(() => new Map());
    setArmed(null);
  };

  const shuffle = () => {
    if (!viewerId) return;
    const ids = myRack.map((t) => t.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setRackOrder((o) => ({ ...o, [viewerId]: ids }));
  };

  const placeTile = (tileId: string, index: number) => {
    const tile = myRack.find((t) => t.id === tileId);
    if (!tile) return;
    const existingLetter = pending.get(tileId)?.blankLetter;
    if (tile.letter === null && !existingLetter) {
      setBlankPrompt({ tileId, index });
      return;
    }
    setPending((m) => new Map(m).set(tileId, { index, blankLetter: existingLetter }));
    setArmed(null);
    sfx.place();
  };

  const returnTile = (tileId: string, slot?: number) => {
    setPending((m) => {
      const next = new Map(m);
      next.delete(tileId);
      return next;
    });
    if (slot === undefined || !viewerId) return;
    const visible = rackTiles.map((t) => t.id).filter((id) => id !== tileId);
    const all = (rackOrder[viewerId] ?? myRack.map((t) => t.id)).filter((id) => id !== tileId);
    for (const t of myRack) if (!all.includes(t.id) && t.id !== tileId) all.push(t.id);
    const target = visible[slot];
    all.splice(target ? all.indexOf(target) : all.length, 0, tileId);
    setRackOrder((o) => ({ ...o, [viewerId]: all }));
  };

  const onCellClick = (index: number) => {
    const here = [...pending].find(([, p]) => p.index === index);
    if (here) return returnTile(here[0]);
    if (armed) placeTile(armed, index);
  };

  const onRackClick = (tileId: string) => {
    if (exchange) {
      const next = new Set(exchange);
      if (next.has(tileId)) next.delete(tileId);
      else next.add(tileId);
      setExchange(next);
    } else {
      setArmed((a) => (a === tileId ? null : tileId));
    }
  };

  // --- drag & drop ---------------------------------------------------------

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const onDragStart = (e: DragStartEvent) => {
    const tileId = e.active.data.current?.tileId as string;
    setDragging(myRack.find((t) => t.id === tileId) ?? null);
  };

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const tileId = e.active.data.current?.tileId as string | undefined;
    const over = e.over?.id?.toString();
    if (!tileId || !over) return;
    if (over.startsWith("cell:")) placeTile(tileId, Number(over.slice(5)));
    else if (over.startsWith("slot:")) returnTile(tileId, Number(over.slice(5)));
  };

  // --- keyboard ------------------------------------------------------------

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!canArrange || blankPrompt || e.target instanceof HTMLInputElement) return;
      if (e.key === "Enter" && pending.size > 0 && canAct) {
        e.preventDefault();
        play();
      } else if (e.key === "Escape") {
        recall();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // --- render --------------------------------------------------------------

  const ghost = useMemo(() => {
    if (!view.dispute) return undefined;
    return new Map(view.dispute.tiles.map((t) => [t.row * layout.size + t.col, t]));
  }, [view.dispute, layout.size]);

  const previewScore =
    evaluation?.ok ? evaluation.value.wordScore + (evaluation.value.placed.length === view.settings.rackSize ? view.settings.bingoBonus : 0) : null;

  const showRack = me && (revealed || !playing);

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
      <div className="contents" style={{ ["--cell" as string]: "min(calc((100vh - 13rem) / 15.6), 46px)" }}>
        <div className="flex flex-1 items-start justify-center gap-8 p-6">
          {leftPanel}
          <div className="flex flex-col items-center gap-5">
            <Board
              layout={layout}
              board={view.board}
              pending={view.status === "disputing" ? EMPTY_CELLS : pendingByCell}
              recent={recent}
              wordFlash={wordFlash}
              flashKey={view.moves.length}
              ghost={ghost}
              hidden={isMyTurn ? undefined : opponentDraft}
              interactive={canArrange && !exchange}
              onCellClick={onCellClick}
            />

            {me && (
              <div className="relative">
                <Rack
                  tiles={showRack ? rackTiles : []}
                  rackSize={view.settings.rackSize}
                  interactive={canArrange}
                  selected={exchange ?? undefined}
                  armed={armed}
                  onTileClick={onRackClick}
                />
                {handoff && playing && !revealed && (
                  <button
                    onClick={() => setRevealedFor(viewerId)}
                    className="absolute inset-0 flex items-center justify-center rounded-2xl bg-ink-700/95 font-display text-xl transition hover:bg-ink-700"
                  >
                    {names[viewerId!]} is aan de beurt — klik om je stenen te zien
                  </button>
                )}
              </div>
            )}
          </div>

          <FlowColumns>
            <Scoreboard view={view} names={names} showPresence={showPresence} />

            {view.startedAt !== undefined && <GameClock startedAt={view.startedAt} endedAt={view.endedAt} offset={clockOffset} />}

            {playing && view.turnDeadline && (
              <Countdown
                key={`turn-${view.turnDeadline}`}
                deadline={view.turnDeadline}
                offset={clockOffset}
                label={isMyTurn ? "Jouw beurt" : `${names[current.id]} is aan de beurt`}
                onExpire={() => me && run({ type: "timeout" }, { silent: true })}
              />
            )}
            {!view.turnDeadline && playing && !handoff && (
              <p className="text-center font-display text-cream/70">{isMyTurn ? "Jouw beurt!" : `${names[current.id]} is aan de beurt`}</p>
            )}

            {notice && (
              <p
                className={`rounded-2xl px-4 py-3 text-sm ${
                  notice.tone === "error" ? "bg-coral/15 text-coral" : notice.tone === "good" ? "bg-mint/15 text-mint" : "bg-sky/15 text-sky"
                }`}
              >
                {notice.text}
              </p>
            )}

            {view.status === "disputing" && view.dispute && (
              <div className="flex flex-col gap-4">
                <DisputePanel
                  view={view}
                  names={names}
                  canVoteFor={canVoteFor}
                  onVote={(playerId, approve) => run({ type: "vote", playerId, approve })}
                />
                {view.dispute.deadline && (
                  <Countdown
                    key={`dispute-${view.dispute.deadline}`}
                    deadline={view.dispute.deadline}
                    offset={clockOffset}
                    label="Stemming"
                    onExpire={() => me && run({ type: "resolveDispute" }, { silent: true })}
                  />
                )}
              </div>
            )}

            {canAct || (isMyTurn && busy) ? (
              <div className="flex flex-col gap-3 rounded-3xl bg-ink-800/80 p-4 ring-1 ring-white/5">
                {exchange ? (
                  <>
                    <p className="text-sm text-cream/70">Klik op de stenen die je wilt ruilen.</p>
                    <div className="flex gap-2">
                      <Button
                        tone="primary"
                        disabled={exchange.size === 0 || busy}
                        onClick={() => run({ type: "exchange", playerId: viewerId!, tileIds: [...exchange] })}
                      >
                        Ruil {exchange.size || ""}
                      </Button>
                      <Button onClick={() => setExchange(null)}>Annuleren</Button>
                    </div>
                  </>
                ) : (
                  <>
                    <Preview evaluation={evaluation} score={previewScore} known={words.known} languages={languagesOf(view.settings)} approved={approvedKeys} />
                    <div className="grid grid-cols-2 gap-2">
                      <Button tone="primary" disabled={pending.size === 0 || busy} onClick={play} className="col-span-2">
                        {busy ? "Even geduld…" : `Leggen${previewScore !== null ? ` (+${previewScore})` : ""}`}
                      </Button>
                      {view.lastRejection && view.settings.features.disputes && !hasUsedDispute(view, viewerId!) && (
                        <Button tone="coral" disabled={busy} onClick={() => run({ type: "dispute", playerId: viewerId! })} className="col-span-2">
                          Betwisten — laat de groep stemmen
                        </Button>
                      )}
                      {view.lastRejection && view.settings.features.disputes && hasUsedDispute(view, viewerId!) && (
                        <p className="col-span-2 text-xs text-cream/50">Je hebt je brabbelwoord voor dit spel al gebruikt.</p>
                      )}
                      <Button onClick={pending.size ? recall : shuffle}>{pending.size ? "Terugleggen" : "Schudden"}</Button>
                      <Button
                        disabled={view.bagCount < view.settings.rackSize || busy}
                        onClick={() => {
                          recall();
                          setExchange(new Set());
                        }}
                      >
                        Ruilen
                      </Button>
                      <Button disabled={busy} onClick={() => run({ type: "pass", playerId: viewerId! })}>
                        Passen
                      </Button>
                      <Button
                        disabled={busy}
                        onClick={() => confirm(`${names[viewerId!]}: Stoppen met leggen? Je score blijft staan en telt mee voor de winst; de anderen mogen nog doorspelen.`) && run({ type: "resign", playerId: viewerId! })}
                      >
                        Stoppen
                      </Button>
                    </div>
                    <p className="text-xs text-cream/40">Sleep stenen of klik een steen en dan een vakje. Enter = leggen, Esc = terug.</p>
                  </>
                )}
              </div>
            ) : (
              canArrange &&
              !isMyTurn && (
                <>
                  <div className="flex flex-col gap-3 rounded-3xl bg-ink-800/50 p-4 ring-1 ring-white/5">
                    <Preview evaluation={evaluation} score={previewScore} known={words.known} languages={languagesOf(view.settings)} approved={approvedKeys} />
                    <div className="grid grid-cols-2 gap-2">
                      <Button tone="primary" disabled className="col-span-2">
                        Wacht op je beurt{previewScore !== null ? ` (+${previewScore})` : ""}
                      </Button>
                      <Button onClick={pending.size ? recall : shuffle} className="col-span-2">
                        {pending.size ? "Terugleggen" : "Schudden"}
                      </Button>
                    </div>
                    <p className="text-xs text-cream/40">
                      Leg alvast stenen klaar en kijk of je woord bestaat. Leggen kan zodra je aan de beurt bent.
                    </p>
                  </div>
                  <div className="flex justify-end">
                    <button
                      onClick={() => confirm("Stoppen met leggen? Je score blijft staan en telt mee voor de winst; de anderen mogen nog doorspelen.") && run({ type: "resign", playerId: viewerId! })}
                      className="text-xs text-cream/40 hover:text-coral"
                    >
                      Stoppen
                    </button>
                  </div>
                </>
              )
            )}

            <MoveLog moves={view.moves} names={names} />
            {view.status === "ended" && !showEnd && view.brabbelVote && (
              <BrabbelVotePanel view={view} names={names} canVoteFor={canVoteFor} offset={clockOffset} run={run} canResolve={Boolean(me)} />
            )}
            {(view.brabbelCandidates?.length ?? 0) > 0 && view.status !== "ended" && (
              <p className="text-xs text-cream/50">
                Brabbel-kandidaten: {view.brabbelCandidates!.map((c) => `${c.display} (${names[c.playerId]})`).join(", ")}
              </p>
            )}
            {brabbelboek && brabbelboek.size > 0 && (
              <p className="text-xs text-cream/50">Brabbelboek: {[...brabbelboek].map((k) => k.replaceAll("Ĳ", "IJ")).join(", ")}</p>
            )}
            {sidebarExtra}
          </FlowColumns>
        </div>

        <DragOverlay dropAnimation={null}>
          {dragging && (
            <div style={{ width: "calc(var(--cell) * 1.35)", height: "calc(var(--cell) * 1.35)", fontSize: "calc(var(--cell) * 0.8)" }}>
              <TileFace letter={dragging.letter} points={dragging.points} isBlank={dragging.letter === null} className="rotate-6 scale-110" />
            </div>
          )}
        </DragOverlay>

        {lastMove && <MoveFlash key={view.moves.length} move={lastMove} names={names} />}

        {blankPrompt && (
          <BlankPicker
            letters={alphabetFor(languagesOf(view.settings))}
            onCancel={() => setBlankPrompt(null)}
            onPick={(letter) => {
              setPending((m) => new Map(m).set(blankPrompt.tileId, { index: blankPrompt.index, blankLetter: letter }));
              setBlankPrompt(null);
              setArmed(null);
            }}
          />
        )}

        {view.status === "ended" && showEnd && (
          <EndScreen
            view={view}
            names={names}
            onClose={() => setShowEnd(false)}
            actions={endActions}
            summary={endSummary}
            brabbel={
              view.brabbelVote && (
                <BrabbelVotePanel view={view} names={names} canVoteFor={canVoteFor} offset={clockOffset} run={run} canResolve={Boolean(me)} />
              )
            }
          />
        )}
      </div>
    </DndContext>
  );
}

const EMPTY = new Map<string, { index: number; blankLetter?: string }>();
const EMPTY_CELLS = new Map<number, PendingTile>();
const EMPTY_SET = new Set<number>();

/** Cell indexes of every word (2+ tiles) running through the newly placed tiles. */
function wordCellsOf(board: GameView["board"], size: number, placements: Placement[]): Set<number> {
  const cells = new Set<number>();
  const filled = (r: number, c: number) => r >= 0 && c >= 0 && r < size && c < size && board[r * size + c] !== null;
  for (const p of placements) {
    for (const [dr, dc] of [[0, 1], [1, 0]] as const) {
      let r = p.row;
      let c = p.col;
      while (filled(r - dr, c - dc)) {
        r -= dr;
        c -= dc;
      }
      const line: number[] = [];
      while (filled(r, c)) {
        line.push(r * size + c);
        r += dr;
        c += dc;
      }
      if (line.length > 1) for (const i of line) cells.add(i);
    }
  }
  return cells;
}

// ---------------------------------------------------------------------------

export function Button({
  children,
  onClick,
  disabled,
  tone = "plain",
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "plain" | "primary" | "coral";
  className?: string;
}) {
  const tones = {
    plain: "bg-ink-700 hover:bg-ink-700/70",
    primary: "bg-sun text-ink-950 hover:brightness-110",
    coral: "bg-coral text-ink-950 hover:brightness-110",
  };
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-xl px-3 py-2 font-display font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${tones[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

/** How long the game has been going (or lasted, once it ended). */
function GameClock({ startedAt, endedAt, offset }: { startedAt: number; endedAt?: number; offset: number }) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    if (endedAt !== undefined) return;
    const id = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(id);
  }, [endedAt, offset]);
  const total = Math.max(0, Math.floor(((endedAt ?? now) - startedAt) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  const time = h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
  return (
    <div className="flex items-center justify-between rounded-2xl bg-ink-800/80 px-4 py-2" title="Speeltijd">
      <span className="text-sm text-cream/70">⏱️ {endedAt !== undefined ? "Gespeeld" : "Speeltijd"}</span>
      <span className="font-display text-lg tabular-nums text-cream/80">{time}</span>
    </div>
  );
}

function Countdown({ deadline, offset, label, onExpire }: { deadline: number; offset: number; label: string; onExpire: () => void }) {
  const [now, setNow] = useState(() => Date.now() + offset);
  const fired = useRef(false);
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  });
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now() + offset;
      setNow(t);
      // Small grace period so the server agrees the time is up.
      if (t >= deadline + 500 && !fired.current) {
        fired.current = true;
        expire.current();
      }
    }, 250);
    return () => clearInterval(id);
  }, [deadline, offset]);
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  const urgent = left <= 15;
  return (
    <div className="flex items-center justify-between rounded-2xl bg-ink-800/80 px-4 py-2">
      <span className="text-sm text-cream/70">{label}</span>
      <span className={`font-display text-2xl tabular-nums ${urgent ? "text-coral" : ""}`}>
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </span>
    </div>
  );
}

function Preview({
  evaluation,
  score,
  known,
  languages,
  approved,
}: {
  evaluation: ReturnType<typeof evaluatePlacement> | null;
  score: number | null;
  known: ReturnType<typeof useWordCheck>["known"];
  languages: DictLanguage[];
  /** Words approved earlier in this game. */
  approved: Set<string>;
}) {
  if (!evaluation) return <p className="text-sm text-cream/50">Leg stenen op het bord.</p>;
  if (!evaluation.ok) return <p className="text-sm text-cream/60">{evaluation.error.message}</p>;
  return (
    <ul className="flex flex-wrap gap-2">
      {evaluation.value.words.map((w, i) => {
        const k = known[w.key];
        const valid = approved.has(w.key) || (k && languages.some((l) => k[l]));
        return (
          <li
            key={i}
            className={`rounded-lg px-2 py-1 font-display text-sm ${
              k === undefined ? "bg-ink-700 text-cream/70" : valid ? "bg-mint/20 text-mint" : "bg-coral/20 text-coral"
            }`}
          >
            {w.display} <span className="opacity-70">{w.score}</span>
          </li>
        );
      })}
      {score !== null && <li className="ml-auto font-display text-sm text-sun">= {score}</li>}
    </ul>
  );
}

function DisputePanel({
  view,
  names,
  canVoteFor,
  onVote,
}: {
  view: GameView;
  names: Record<string, string>;
  canVoteFor: (playerId: string) => boolean;
  onVote: (playerId: string, approve: boolean) => void;
}) {
  const dispute = view.dispute!;
  const voters = view.players.filter((p) => !p.resigned && p.id !== dispute.playerId);
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-coral/10 p-4 ring-1 ring-coral/40">
      <p className="font-display text-lg">
        {names[dispute.playerId]} vindt dat <b>{dispute.words.map((w) => w.display).join(", ")}</b> moet tellen.
      </p>
      <ul className="flex flex-col gap-2">
        {voters.map((v) => {
          const vote = dispute.votes[v.id];
          return (
            <li key={v.id} className="flex items-center justify-between">
              <span>{names[v.id]}</span>
              {vote !== undefined ? (
                <span className={vote ? "text-mint" : "text-coral"}>{vote ? "Telt" : "Nee"}</span>
              ) : canVoteFor(v.id) ? (
                <span className="flex gap-2">
                  <button onClick={() => onVote(v.id, true)} className="rounded-lg bg-mint/80 px-3 py-1 font-semibold text-ink-950">
                    Telt!
                  </button>
                  <button onClick={() => onVote(v.id, false)} className="rounded-lg bg-coral/80 px-3 py-1 font-semibold text-ink-950">
                    Nee
                  </button>
                </span>
              ) : (
                <span className="text-cream/40">denkt na…</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-cream/50">Meerderheid beslist. Gelijkspel = afgewezen.</p>
    </div>
  );
}

/** After the game: everybody picks one of this game's approved words for the Brabbelboek. */
function BrabbelVotePanel({
  view,
  names,
  canVoteFor,
  offset,
  run,
  canResolve,
}: {
  view: GameView;
  names: Record<string, string>;
  canVoteFor: (playerId: string) => boolean;
  offset: number;
  run: (action: GameAction, opts?: { silent?: boolean }) => void;
  canResolve: boolean;
}) {
  const vote = view.brabbelVote!;
  const candidates = view.brabbelCandidates ?? [];
  const byKey = new Map(candidates.map((c) => [c.key, c]));
  const winner = vote.winner ? byKey.get(vote.winner) : undefined;

  if (winner) {
    return (
      <div className="rounded-2xl bg-mint/10 px-4 py-3 text-sm ring-1 ring-mint/30">
        📖 <b>{winner.display}</b> van {names[winner.playerId]} gaat het Brabbelboek in
        {vote.byLot ? " (gelijkspel, beslist door loting)" : ""}!
      </div>
    );
  }

  const counts = new Map<string, number>();
  for (const key of Object.values(vote.votes)) counts.set(key, (counts.get(key) ?? 0) + 1);
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-sun/10 p-4 ring-1 ring-sun/30">
      <div>
        <p className="font-display text-lg">📖 {vote.round === 1 ? "Welk woord gaat het Brabbelboek in?" : "Tiebreak!"}</p>
        <p className="text-xs text-cream/60">
          {vote.round === 1
            ? "Elke speler kiest één woord. Bij gelijkspel stemmen jullie opnieuw tussen de koplopers."
            : "Het was gelijk. Nog één keer kiezen; is het weer gelijk, dan beslist het lot."}
        </p>
      </div>
      <ul className="flex flex-wrap gap-2">
        {vote.options.map((key) => (
          <li key={key} className="rounded-xl bg-ink-900/60 px-3 py-1.5">
            <span className="font-display tracking-wide text-coral">{byKey.get(key)?.display ?? key}</span>{" "}
            <span className="text-xs text-cream/50">van {names[byKey.get(key)?.playerId ?? ""] ?? "?"}</span>
            {counts.get(key) ? <span className="ml-2 text-xs text-sun">{counts.get(key)}×</span> : null}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-2">
        {vote.voters.map((voterId) => {
          const choice = vote.votes[voterId];
          return (
            <li key={voterId} className="flex flex-wrap items-center justify-between gap-2">
              <span>{names[voterId]}</span>
              {choice !== undefined ? (
                <span className="text-mint">✓ gestemd</span>
              ) : canVoteFor(voterId) ? (
                <span className="flex flex-wrap gap-1">
                  {vote.options.map((key) => (
                    <button
                      key={key}
                      onClick={() => run({ type: "brabbelVote", playerId: voterId, key })}
                      className="rounded-lg bg-sun/80 px-2.5 py-1 text-sm font-semibold text-ink-950 hover:brightness-110"
                    >
                      {byKey.get(key)?.display ?? key}
                    </button>
                  ))}
                </span>
              ) : (
                <span className="text-cream/40">kiest…</span>
              )}
            </li>
          );
        })}
      </ul>
      {vote.deadline && (
        <Countdown
          key={`brabbel-${vote.round}-${vote.deadline}`}
          deadline={vote.deadline}
          offset={offset}
          label="Stemming"
          onExpire={() => canResolve && run({ type: "resolveBrabbelVote" }, { silent: true })}
        />
      )}
    </div>
  );
}

function EndScreen({
  view,
  names,
  onClose,
  actions,
  summary,
  brabbel,
}: {
  view: GameView;
  names: Record<string, string>;
  onClose: () => void;
  actions?: ReactNode;
  summary?: ReactNode;
  brabbel?: ReactNode;
}) {
  const ranking = standings(view);
  const best = view.moves.reduce<{ score: number; text: string; who: string } | null>((acc, m) => {
    if (m.type !== "play" || (acc && acc.score >= m.score)) return acc;
    return { score: m.score, text: m.words.map((w) => w.display).join(", "), who: names[m.playerId] };
  }, null);
  const reason = { out: "Iemand speelde de laatste steen.", scoreless: "Iedereen paste twee keer.", resign: "Iedereen stopte, of de laatste speler stond al voor." }[
    view.endReason ?? "out"
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink-950/70 backdrop-blur-sm">
      <div className="w-104 rounded-3xl bg-ink-800 p-8 shadow-2xl">
        <p className="font-display text-3xl">
          {view.winnerIds.map((id) => names[id]).join(" & ")} {view.winnerIds.length > 1 ? "winnen" : "wint"}! 🎉
        </p>
        <p className="mt-1 text-sm text-cream/50">{reason}</p>
        <ol className="mt-6 flex flex-col gap-2">
          {ranking.map((r) => (
            <li key={r.playerId} className="flex justify-between font-display text-lg">
              <span>
                {r.rank}. {names[r.playerId]} {r.resigned && <span className="text-sm text-cream/40">(gestopt)</span>}
              </span>
              <span className="tabular-nums">{r.score}</span>
            </li>
          ))}
        </ol>
        {best && (
          <p className="mt-6 rounded-2xl bg-sun/10 px-4 py-3 text-sm">
            Beste zet: <b>{best.text}</b> door {best.who} (+{best.score})
          </p>
        )}
        {summary}
        {brabbel && <div className="mt-6">{brabbel}</div>}
        <div className="mt-6 flex gap-2">
          {actions}
          <Button onClick={onClose}>Bekijk het bord</Button>
        </div>
      </div>
    </div>
  );
}
