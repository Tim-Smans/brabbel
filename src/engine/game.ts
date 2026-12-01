import { getLayout } from "./layouts";
import { evaluatePlacement, type EvaluatedPlay } from "./placement";
import { isBotId } from "./players";
import { nextRandom, shuffleInPlace } from "./rng";
import { languagesOf, resolveSettings, type SettingsInput } from "./settings";
import { createBag, rackValue } from "./tiles";
import type {
  ActionResult,
  CheckedWord,
  DictLanguage,
  EndReason,
  EngineContext,
  FormedWord,
  GameAction,
  GameError,
  GameEvent,
  GameSettings,
  GameState,
  MoveRecord,
  Placement,
  PlayerState,
  WordSource,
} from "./types";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

export interface CreateGameOptions {
  playerIds: string[];
  settings?: SettingsInput;
  seed: number;
  now: number;
}

export function createGame({ playerIds, settings: input, seed, now }: CreateGameOptions): GameState {
  if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) {
    throw new Error(`A game needs ${MIN_PLAYERS}-${MAX_PLAYERS} players`);
  }
  if (new Set(playerIds).size !== playerIds.length) throw new Error("Duplicate player ids");

  const settings = resolveSettings(input);
  const layout = getLayout(settings.layoutId);
  const bag = createBag(settings.languages);
  const rngState = shuffleInPlace(bag, seed | 0);

  const players: PlayerState[] = playerIds.map((id) => ({
    id,
    rack: bag.splice(-settings.rackSize),
    score: 0,
    resigned: false,
  }));

  return {
    version: 1,
    settings,
    board: new Array(layout.size * layout.size).fill(null),
    bag,
    players,
    currentPlayerIndex: 0,
    turn: 1,
    scorelessTurns: 0,
    status: "playing",
    turnDeadline: deadline(settings.turnSeconds, now),
    lastRejection: null,
    dispute: null,
    moves: [],
    rngState,
    endReason: null,
    winnerIds: [],
    startedAt: now,
  };
}

/** Check every formed word against the dictionaries allowed by the lobby settings. */
export function checkWords(
  words: FormedWord[],
  settings: GameSettings,
  ctx: Pick<EngineContext, "lexicon" | "brabbelboek">,
  accepted?: ReadonlySet<string>,
): CheckedWord[] {
  const { features } = settings;
  const languages = languagesOf(settings);
  return words.map((word) => {
    const sources: WordSource[] = languages.filter((l) => ctx.lexicon.has(l, word.key));
    if (features.brabbelboek && ctx.brabbelboek?.has(word.key)) sources.push("brabbel");
    if (sources.length === 0 && accepted?.has(word.key)) sources.push("dispute");
    return { word, sources, valid: sources.length > 0 };
  });
}

/**
 * Bonus for a move whose words need at least two languages: no single
 * language knows all of its dictionary words (e.g. an NL-only and an EN-only word).
 */
export function bilingualBonus(checked: CheckedWord[], settings: GameSettings): number {
  const languages = languagesOf(settings);
  if (languages.length < 2 || settings.features.bilingualBonus <= 0) return 0;
  const fromDictionary = checked.filter((c) => c.sources.some((s) => languages.includes(s as DictLanguage)));
  if (fromDictionary.length < 2) return 0;
  const oneLanguageSuffices = languages.some((l) => fromDictionary.every((c) => c.sources.includes(l)));
  return oneLanguageSuffices ? 0 : settings.features.bilingualBonus;
}

export interface MovePreview {
  words: CheckedWord[];
  score: number;
  bonuses: { bingo: number; bilingual: number };
}

/** Score preview without changing the state. Used by the client while dragging tiles. */
export function previewPlay(
  state: GameState,
  playerId: string,
  placements: Placement[],
  ctx: Pick<EngineContext, "lexicon" | "brabbelboek">,
): { ok: true; value: MovePreview } | { ok: false; error: GameError } {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return fail("unknown-player", "Onbekende speler.");
  const evaluated = evaluatePlacement(state, player, placements);
  if (!evaluated.ok) return evaluated;
  const words = checkWords(evaluated.value.words, state.settings, ctx, candidateKeys(state));
  const bonuses = computeBonuses(evaluated.value, words, state.settings);
  return {
    ok: true,
    value: { words, bonuses, score: evaluated.value.wordScore + bonuses.bingo + bonuses.bilingual },
  };
}

/** Words approved by vote earlier in this game: they count for the rest of it. */
export function candidateKeys(state: Pick<GameState, "brabbelCandidates">): Set<string> {
  return new Set((state.brabbelCandidates ?? []).map((c) => c.key));
}

/** Has this player already had a word approved this game? (one per player per game) */
export function hasUsedDispute(state: Pick<GameState, "brabbelCandidates">, playerId: string): boolean {
  return (state.brabbelCandidates ?? []).some((c) => c.playerId === playerId);
}

export function applyAction(state: GameState, action: GameAction, ctx: EngineContext): ActionResult {
  if (state.status === "ended" && action.type !== "brabbelVote" && action.type !== "resolveBrabbelVote") {
    return fail("game-ended", "Dit spel is al afgelopen.");
  }
  const s = structuredClone(state);
  const events: GameEvent[] = [];

  switch (action.type) {
    case "play": {
      const turnError = requireTurn(s, action.playerId);
      if (turnError) return { ok: false, error: turnError };
      const player = s.players[s.currentPlayerIndex];
      const evaluated = evaluatePlacement(s, player, action.placements);
      if (!evaluated.ok) return evaluated;
      const checked = checkWords(evaluated.value.words, s.settings, ctx, candidateKeys(s));
      const invalid = checked.filter((c) => !c.valid).map((c) => ({ key: c.word.key, display: c.word.display }));
      if (invalid.length > 0) {
        s.lastRejection = { playerId: player.id, placements: action.placements, invalidWords: invalid };
        events.push({ type: "move-rejected", playerId: player.id, invalidWords: invalid });
        return { ok: true, state: s, events };
      }
      commitPlay(s, player, action.placements, evaluated.value, checked, false, ctx.now, events);
      break;
    }

    case "exchange": {
      const turnError = requireTurn(s, action.playerId);
      if (turnError) return { ok: false, error: turnError };
      const player = s.players[s.currentPlayerIndex];
      const ids = action.tileIds;
      if (!Array.isArray(ids) || ids.length === 0) return fail("no-tiles", "Kies minstens één steen om te ruilen.");
      if (new Set(ids).size !== ids.length) return fail("duplicate-tile", "Je kiest dezelfde steen twee keer.");
      if (s.bag.length < s.settings.rackSize) {
        return fail("bag-too-small", `Ruilen kan alleen als er nog minstens ${s.settings.rackSize} stenen in de zak zitten.`);
      }
      const returned = [];
      for (const id of ids) {
        const index = player.rack.findIndex((t) => t.id === id);
        if (index === -1) return fail("tile-not-in-rack", "Die steen zit niet in je rek.");
        returned.push(...player.rack.splice(index, 1));
      }
      draw(s, player, returned.length);
      s.bag.push(...returned);
      s.rngState = shuffleInPlace(s.bag, s.rngState);
      record(s, { type: "exchange", playerId: player.id, turn: s.turn, count: returned.length }, events);
      endScorelessTurn(s, ctx.now, events);
      break;
    }

    case "pass": {
      const turnError = requireTurn(s, action.playerId);
      if (turnError) return { ok: false, error: turnError };
      record(s, { type: "pass", playerId: action.playerId, turn: s.turn, reason: "pass" }, events);
      endScorelessTurn(s, ctx.now, events);
      break;
    }

    case "timeout": {
      if (s.status !== "playing") return fail("not-playing", "Er loopt nu geen beurt.");
      if (s.turnDeadline === null || ctx.now < s.turnDeadline) return fail("not-expired", "De tijd is nog niet om.");
      const player = s.players[s.currentPlayerIndex];
      record(s, { type: "pass", playerId: player.id, turn: s.turn, reason: "timeout" }, events);
      endScorelessTurn(s, ctx.now, events);
      break;
    }

    case "resign": {
      const index = s.players.findIndex((p) => p.id === action.playerId);
      if (index === -1) return fail("unknown-player", "Onbekende speler.");
      const player = s.players[index];
      if (player.resigned) return fail("already-resigned", "Je hebt al opgegeven.");
      player.resigned = true;
      record(s, { type: "resign", playerId: player.id, turn: s.turn }, events);

      // Stopping freezes your score, it still counts. The others play on,
      // unless nobody is left or the last one already leads.
      if (nothingLeftToPlayFor(s)) {
        s.dispute = null;
        endGame(s, "resign", events, ctx.now);
        break;
      }
      if (s.status === "disputing" && s.dispute) {
        if (s.dispute.playerId === player.id) {
          s.dispute = null;
          s.status = "playing";
          advanceTurn(s, ctx.now);
        } else {
          delete s.dispute.votes[player.id];
          if (allVoted(s)) resolveDispute(s, ctx, events);
        }
      } else if (index === s.currentPlayerIndex) {
        advanceTurn(s, ctx.now);
      }
      break;
    }

    case "dispute": {
      if (!s.settings.features.disputes) return fail("disputes-off", "Betwisten staat uit in deze lobby.");
      const turnError = requireTurn(s, action.playerId);
      if (turnError) return { ok: false, error: turnError };
      const rejection = s.lastRejection;
      if (!rejection || rejection.playerId !== action.playerId) {
        return fail("nothing-to-dispute", "Er is geen afgewezen woord om te betwisten.");
      }
      if (hasUsedDispute(s, action.playerId)) {
        return fail("dispute-used", "Je hebt dit spel al een woord laten goedkeuren. Eén per spel!");
      }
      const player = s.players[s.currentPlayerIndex];
      const evaluated = evaluatePlacement(s, player, rejection.placements);
      if (!evaluated.ok) return evaluated;
      s.status = "disputing";
      s.turnDeadline = null;
      s.dispute = {
        playerId: player.id,
        placements: rejection.placements,
        tiles: evaluated.value.placed.map((t) => ({
          row: t.row,
          col: t.col,
          letter: t.boardTile.letter,
          points: t.boardTile.points,
          isBlank: t.boardTile.isBlank,
        })),
        words: rejection.invalidWords,
        votes: {},
        deadline: deadline(s.settings.disputeSeconds, ctx.now),
      };
      events.push({ type: "dispute-started", playerId: player.id, words: rejection.invalidWords });
      break;
    }

    case "vote": {
      if (s.status !== "disputing" || !s.dispute) return fail("no-dispute", "Er loopt geen stemming.");
      if (!voters(s).includes(action.playerId)) return fail("not-a-voter", "Jij mag niet stemmen over dit woord.");
      if (action.playerId in s.dispute.votes) return fail("already-voted", "Je hebt al gestemd.");
      s.dispute.votes[action.playerId] = Boolean(action.approve);
      if (allVoted(s)) resolveDispute(s, ctx, events);
      break;
    }

    case "resolveDispute": {
      if (s.status !== "disputing" || !s.dispute) return fail("no-dispute", "Er loopt geen stemming.");
      if (s.dispute.deadline === null || ctx.now < s.dispute.deadline) {
        return fail("not-expired", "De stemming loopt nog.");
      }
      resolveDispute(s, ctx, events);
      break;
    }

    case "brabbelVote": {
      const vote = s.brabbelVote;
      if (!vote || vote.winner !== null) return fail("no-brabbel-vote", "Er loopt geen Brabbelboek-stemming.");
      if (!vote.voters.includes(action.playerId)) return fail("not-a-voter", "Jij mag hier niet over stemmen.");
      if (action.playerId in vote.votes) return fail("already-voted", "Je hebt al gestemd.");
      if (!vote.options.includes(action.key)) return fail("unknown-option", "Op dat woord kun je niet stemmen.");
      vote.votes[action.playerId] = action.key;
      if (vote.voters.every((id) => id in vote.votes)) resolveBrabbelVote(s, ctx.now, events);
      break;
    }

    case "resolveBrabbelVote": {
      const vote = s.brabbelVote;
      if (!vote || vote.winner !== null) return fail("no-brabbel-vote", "Er loopt geen Brabbelboek-stemming.");
      if (vote.deadline === null || ctx.now < vote.deadline) return fail("not-expired", "De stemming loopt nog.");
      resolveBrabbelVote(s, ctx.now, events);
      break;
    }

    default:
      return fail("unknown-action", "Onbekende actie.");
  }

  return { ok: true, state: s, events };
}

/** Final ranking by score, also for players who stopped early; equal scores share a rank. */
export function standings(state: {
  players: { id: string; score: number; resigned: boolean }[];
}): { playerId: string; score: number; rank: number; resigned: boolean }[] {
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  let rank = 0;
  return sorted.map((p, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.score !== p.score) rank = i + 1;
    return { playerId: p.id, score: p.score, rank, resigned: p.resigned };
  });
}

// ---------------------------------------------------------------------------

function fail(code: string, message: string): { ok: false; error: GameError } {
  return { ok: false, error: { code, message } };
}

function deadline(seconds: number, now: number): number | null {
  return seconds > 0 ? now + seconds * 1000 : null;
}

function requireTurn(s: GameState, playerId: string): GameError | null {
  if (s.status === "disputing") return { code: "disputing", message: "Wacht tot de stemming klaar is." };
  if (s.status !== "playing") return { code: "not-playing", message: "Er loopt nu geen beurt." };
  if (s.players[s.currentPlayerIndex]?.id !== playerId) return { code: "not-your-turn", message: "Je bent niet aan de beurt." };
  return null;
}

function activePlayers(s: GameState): PlayerState[] {
  return s.players.filter((p) => !p.resigned);
}

/** Everybody stopped, or one player is left and already ahead of everyone. */
function nothingLeftToPlayFor(s: GameState): boolean {
  const active = activePlayers(s);
  if (active.length === 0) return true;
  if (active.length > 1) return false;
  return s.players.every((p) => p === active[0] || p.score < active[0].score);
}

function voters(s: GameState): string[] {
  return activePlayers(s)
    .map((p) => p.id)
    .filter((id) => id !== s.dispute?.playerId);
}

function allVoted(s: GameState): boolean {
  return s.dispute !== null && voters(s).every((id) => id in s.dispute!.votes);
}

function computeBonuses(play: EvaluatedPlay, checked: CheckedWord[], settings: GameSettings) {
  return {
    bingo: play.placed.length === settings.rackSize ? settings.bingoBonus : 0,
    bilingual: bilingualBonus(checked, settings),
  };
}

function draw(s: GameState, player: PlayerState, count: number) {
  const n = Math.min(count, s.bag.length);
  if (n > 0) player.rack.push(...s.bag.splice(-n));
}

function record(s: GameState, move: MoveRecord, events: GameEvent[]) {
  s.moves.push(move);
  events.push({ type: "move-played", move });
}

function commitPlay(
  s: GameState,
  player: PlayerState,
  placements: Placement[],
  play: EvaluatedPlay,
  checked: CheckedWord[],
  disputed: boolean,
  now: number,
  events: GameEvent[],
) {
  const n = getLayout(s.settings.layoutId).size;
  for (const t of play.placed) {
    s.board[t.row * n + t.col] = t.boardTile;
    player.rack.splice(
      player.rack.findIndex((r) => r.id === t.tile.id),
      1,
    );
  }
  const bonuses = computeBonuses(play, checked, s.settings);
  const score = play.wordScore + bonuses.bingo + bonuses.bilingual;
  player.score += score;
  record(
    s,
    {
      type: "play",
      playerId: player.id,
      turn: s.turn,
      placements,
      words: checked.map((c) => ({ key: c.word.key, display: c.word.display, score: c.word.score, sources: c.sources })),
      score,
      bonuses,
      disputed,
    },
    events,
  );
  s.scorelessTurns = 0;
  draw(s, player, s.settings.rackSize - player.rack.length);

  if (player.rack.length === 0 && s.bag.length === 0) {
    endGame(s, "out", events, now, player.id);
  } else {
    advanceTurn(s, now);
  }
}

/** After a pass, exchange, timeout or failed dispute. */
function endScorelessTurn(s: GameState, now: number, events: GameEvent[]) {
  s.scorelessTurns++;
  // Every active player passed twice in a row: nobody can or wants to move.
  if (s.scorelessTurns >= activePlayers(s).length * 2) {
    endGame(s, "scoreless", events, now);
  } else {
    advanceTurn(s, now);
  }
}

function advanceTurn(s: GameState, now: number) {
  const count = s.players.length;
  let next = s.currentPlayerIndex;
  for (let i = 0; i < count; i++) {
    next = (next + 1) % count;
    if (!s.players[next].resigned) break;
  }
  s.currentPlayerIndex = next;
  s.turn++;
  s.lastRejection = null;
  s.turnDeadline = deadline(s.settings.turnSeconds, now);
}

function resolveDispute(s: GameState, ctx: EngineContext, events: GameEvent[]) {
  const dispute = s.dispute!;
  const votes = Object.values(dispute.votes);
  const approved = votes.filter(Boolean).length > votes.filter((v) => !v).length;

  s.dispute = null;
  s.status = "playing";
  s.lastRejection = null;
  events.push({ type: "dispute-resolved", approved, words: dispute.words, votes: dispute.votes });

  const player = s.players.find((p) => p.id === dispute.playerId)!;

  if (approved) {
    // This player's one approved word(s) for this game: Brabbelboek candidates.
    const known = candidateKeys(s);
    s.brabbelCandidates = [
      ...(s.brabbelCandidates ?? []),
      ...dispute.words.filter((w) => !known.has(w.key)).map((w) => ({ key: w.key, display: w.display, playerId: player.id })),
    ];
    const evaluated = evaluatePlacement(s, player, dispute.placements);
    if (evaluated.ok) {
      const accepted = new Set(dispute.words.map((w) => w.key));
      const checked = checkWords(evaluated.value.words, s.settings, ctx, accepted);
      commitPlay(s, player, dispute.placements, evaluated.value, checked, true, ctx.now, events);
      return;
    }
    // The board cannot have changed during a dispute, so this is unreachable;
    // fall through to "rejected" to stay safe.
  }

  if (s.settings.features.failedDisputePenalty === "lose-turn") {
    record(s, { type: "pass", playerId: player.id, turn: s.turn, reason: "failed-dispute" }, events);
    endScorelessTurn(s, ctx.now, events);
  } else {
    s.turnDeadline = deadline(s.settings.turnSeconds, ctx.now);
  }
}

function endGame(s: GameState, reason: EndReason, events: GameEvent[], now: number, outPlayerId?: string) {
  // Players who stopped keep their tiles, so their rack counts against them too.
  if (reason === "out" && outPlayerId) {
    let collected = 0;
    for (const p of s.players) {
      if (p.id === outPlayerId) continue;
      const value = rackValue(p.rack);
      p.score -= value;
      collected += value;
    }
    s.players.find((p) => p.id === outPlayerId)!.score += collected;
  } else if (reason === "scoreless") {
    for (const p of s.players) p.score -= rackValue(p.rack);
  }

  // Everybody's score counts, also of players who stopped early.
  const best = Math.max(...s.players.map((p) => p.score));
  s.winnerIds = s.players.filter((p) => p.score === best).map((p) => p.id);
  s.status = "ended";
  s.endReason = reason;
  s.endedAt = now;
  s.turnDeadline = null;
  s.lastRejection = null;
  events.push({ type: "game-ended", reason, winnerIds: s.winnerIds });
  startBrabbelVote(s, now, events);
}

/** Seconds for the Brabbelboek vote when the lobby plays with a turn timer. */
const BRABBEL_VOTE_SECONDS = 60;

/**
 * After the game the players pick one of the approved words for the
 * Brabbelboek. A single candidate goes in straight away.
 */
function startBrabbelVote(s: GameState, now: number, events: GameEvent[]) {
  const candidates = s.brabbelCandidates ?? [];
  if (!s.settings.features.brabbelboek || candidates.length === 0) return;
  if (candidates.length === 1) return chooseBrabbelWord(s, candidates[0].key, false, events);

  const humans = s.players.filter((p) => !isBotId(p.id));
  const stillHere = humans.filter((p) => !p.resigned);
  const voters = (stillHere.length > 0 ? stillHere : humans).map((p) => p.id);
  s.brabbelVote = {
    options: candidates.map((c) => c.key),
    round: 1,
    voters,
    votes: {},
    deadline: brabbelDeadline(s, now),
    winner: null,
    byLot: false,
  };
  events.push({ type: "brabbel-vote-started", options: s.brabbelVote.options, round: 1 });
  if (voters.length === 0) resolveBrabbelVote(s, now, events); // only bots: the lot decides
}

function brabbelDeadline(s: GameState, now: number): number | null {
  return s.settings.turnSeconds > 0 ? now + BRABBEL_VOTE_SECONDS * 1000 : null;
}

/** Most votes wins. A tie gets one tiebreak round between the tied words; a tie after that is settled by lot. */
function resolveBrabbelVote(s: GameState, now: number, events: GameEvent[]) {
  const vote = s.brabbelVote!;
  const counts = new Map(vote.options.map((k) => [k, 0]));
  for (const key of Object.values(vote.votes)) counts.set(key, (counts.get(key) ?? 0) + 1);
  const most = Math.max(...counts.values());
  const leaders = vote.options.filter((k) => counts.get(k) === most);

  if (leaders.length === 1) return chooseBrabbelWord(s, leaders[0], false, events);
  if (vote.round === 1 && vote.voters.length > 0) {
    s.brabbelVote = { ...vote, options: leaders, round: 2, votes: {}, deadline: brabbelDeadline(s, now) };
    events.push({ type: "brabbel-vote-started", options: leaders, round: 2 });
    return;
  }
  const [r, next] = nextRandom(s.rngState);
  s.rngState = next;
  chooseBrabbelWord(s, leaders[Math.floor(r * leaders.length)], true, events);
}

function chooseBrabbelWord(s: GameState, key: string, byLot: boolean, events: GameEvent[]) {
  const word = (s.brabbelCandidates ?? []).find((c) => c.key === key)!;
  s.brabbelVote = s.brabbelVote
    ? { ...s.brabbelVote, winner: key, byLot, deadline: null }
    : { options: [key], round: 1, voters: [], votes: {}, deadline: null, winner: key, byLot };
  events.push({ type: "brabbel-chosen", word, byLot });
}
