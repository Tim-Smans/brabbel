import { describe, expect, it } from "vitest";
import {
  alphabetFor,
  applyAction,
  bilingualBonus,
  createGame,
  LATIN_LANGUAGES,
  LAYOUTS,
  languagesOf,
  normalizeWord,
  resolveSettings,
  romajiFor,
  standings,
  tileSetFor,
  viewForPlayer,
  type GameEvent,
  type GameState,
  type WordSource,
} from "..";
import type { SettingsInput } from "../settings";
import { act, ctx, newGame, NOW, setRack, word } from "./helpers";

describe("game setup", () => {
  it("is deterministic for a seed", () => {
    const a = createGame({ playerIds: ["a", "b"], seed: 7, now: NOW });
    const b = createGame({ playerIds: ["a", "b"], seed: 7, now: NOW });
    expect(a.players[0].rack).toEqual(b.players[0].rack);
    expect(a.bag).toEqual(b.bag);
  });

  it("deals racks from a full bag", () => {
    const nl = createGame({ playerIds: ["a", "b", "c"], seed: 1, now: NOW });
    expect(nl.bag.length + 21).toBe(102);
    const en = createGame({ playerIds: ["a", "b"], settings: { language: "en" }, seed: 1, now: NOW });
    expect(en.bag.length + 14).toBe(100);
    expect([...en.bag, ...en.players.flatMap((p) => p.rack)].some((t) => t.letter === "IJ")).toBe(false);
  });

  it("rejects invalid player counts", () => {
    expect(() => createGame({ playerIds: ["a"], seed: 1, now: NOW })).toThrow();
    expect(() => createGame({ playerIds: ["a", "b", "c", "d", "e"], seed: 1, now: NOW })).toThrow();
  });
});

describe("board layout", () => {
  it("has the expected premium counts and symmetry", () => {
    const layout = LAYOUTS.brabbel;
    const count = (p: string) => layout.premiums.filter((x) => x === p).length;
    expect([count("TW"), count("DW"), count("TL"), count("DL")]).toEqual([8, 17, 12, 24]);
    const n = layout.size;
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        expect(layout.premiums[r * n + c]).toBe(layout.premiums[c * n + r]);
        expect(layout.premiums[r * n + c]).toBe(layout.premiums[(n - 1 - r) * n + c]);
      }
    expect(layout.premiums[7 * n + 7]).toBe("DW");
  });
});

describe("word normalisation", () => {
  it("normalises Dutch and English entries", () => {
    expect(normalizeWord("één", "nl")).toBe("EEN");
    expect(normalizeWord("bij", "nl")).toBe("BĲ");
    expect(normalizeWord("hijack", "en")).toBe("HIJACK");
    expect(normalizeWord("Amsterdam", "nl")).toBeNull();
    expect(normalizeWord("zo-even", "nl")).toBeNull();
    expect(normalizeWord("a", "en")).toBeNull();
  });
});

describe("pass, exchange, end of game", () => {
  it("exchanges tiles and keeps the bag size", () => {
    const s = newGame();
    const before = s.bag.length;
    const ids = s.players[0].rack.slice(0, 3).map((t) => t.id);
    const { state } = act(s, { type: "exchange", playerId: "p1", tileIds: ids });
    expect(state.bag.length).toBe(before);
    expect(state.players[0].rack).toHaveLength(7);
    expect(state.players[0].rack.some((t) => ids.includes(t.id))).toBe(false);
  });

  it("refuses an exchange when the bag is almost empty", () => {
    const s = newGame();
    s.bag = s.bag.slice(0, 3);
    const r = applyAction(s, { type: "exchange", playerId: "p1", tileIds: [s.players[0].rack[0].id] }, ctx());
    expect(!r.ok && r.error.code).toBe("bag-too-small");
  });

  it("ends after every player passed twice and subtracts rack values", () => {
    let s = newGame();
    setRack(s, "p1", ["Q"]);
    setRack(s, "p2", ["E", "E"]);
    for (const id of ["p1", "p2", "p1", "p2"]) s = act(s, { type: "pass", playerId: id }).state;
    expect(s.status).toBe("ended");
    expect(s.endReason).toBe("scoreless");
    expect(s.players.map((p) => p.score)).toEqual([-10, -2]);
    expect(s.winnerIds).toEqual(["p2"]);
  });

  it("ends when a player plays out with an empty bag", () => {
    const s = newGame();
    s.bag = [];
    setRack(s, "p1", ["K", "A", "T"]);
    setRack(s, "p2", ["Q", "E"]);
    const { state, events } = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["K", "A", "T"], { row: 7, col: 6 }, "H") });
    expect(state.status).toBe("ended");
    expect(state.endReason).toBe("out");
    // 12 for KAT + 11 from p2's rack
    expect(state.players.map((p) => p.score)).toEqual([23, -11]);
    expect(events.at(-1)).toMatchObject({ type: "game-ended", winnerIds: ["p1"] });
  });

  it("lets players stop early: their score still counts and can win", () => {
    let s = newGame(["p1", "p2"]);
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["K", "A", "T"], { row: 7, col: 7 }, "H") }).state;
    // p1 leads and stops; p2 is behind and may play on to catch up.
    s = act(s, { type: "resign", playerId: "p1" }).state;
    expect(s.status).toBe("playing");
    expect(s.players[s.currentPlayerIndex].id).toBe("p2");
    // p2 can't catch up and passes twice: the game ends, p1 wins despite stopping.
    setRack(s, "p1", ["E"]);
    setRack(s, "p2", ["E"]);
    s = act(s, { type: "pass", playerId: "p2" }).state;
    const { state, events } = act(s, { type: "pass", playerId: "p2" });
    expect(state.status).toBe("ended");
    // Both lose their rack (E = 1), also the player who stopped.
    expect(state.players.map((p) => p.score)).toEqual([11, -1]);
    expect(events.at(-1)).toMatchObject({ type: "game-ended", winnerIds: ["p1"] });
    expect(standings(state)).toMatchObject([
      { playerId: "p1", rank: 1, resigned: true },
      { playerId: "p2", rank: 2, resigned: false },
    ]);
  });

  it("ends right away when the last player left already leads", () => {
    let s = newGame(["p1", "p2", "p3"]);
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["K", "A", "T"], { row: 7, col: 7 }, "H") }).state;
    s = act(s, { type: "resign", playerId: "p2" }).state;
    expect(s.status).toBe("playing");
    const { state, events } = act(s, { type: "resign", playerId: "p3" });
    expect(state.status).toBe("ended");
    expect(events.at(-1)).toMatchObject({ type: "game-ended", reason: "resign", winnerIds: ["p1"] });
  });

  it("plays on when the last player left is tied or behind, and ends when everybody stopped", () => {
    let s = newGame(["p1", "p2", "p3"]);
    s = act(s, { type: "resign", playerId: "p1" }).state;
    s = act(s, { type: "resign", playerId: "p3" }).state;
    expect(s.status).toBe("playing");
    expect(s.players[s.currentPlayerIndex].id).toBe("p2");
    const { state } = act(s, { type: "resign", playerId: "p2" });
    expect(state.status).toBe("ended");
    expect(state.winnerIds).toEqual(["p1", "p2", "p3"]);
  });

  it("passes the turn when the timer expires", () => {
    const s = newGame(["p1", "p2"], { turnSeconds: 60 });
    const early = applyAction(s, { type: "timeout" }, ctx({ now: NOW + 59_000 }));
    expect(!early.ok && early.error.code).toBe("not-expired");
    const { state } = act(s, { type: "timeout" }, ctx({ now: NOW + 60_000 }));
    expect(state.players[state.currentPlayerIndex].id).toBe("p2");
    expect(state.turnDeadline).toBe(NOW + 120_000);
  });
});

describe("disputes and the Brabbelboek", () => {
  function rejected(players = ["p1", "p2", "p3"], features = {}) {
    const s = newGame(players, { features });
    setRack(s, "p1", ["B", "R", "O", "E", "E", "E", "E"]);
    const r = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["B", "R", "O"], { row: 7, col: 6 }, "H") });
    return r;
  }

  it("rejects unknown words but keeps the turn", () => {
    const { state, events } = rejected();
    expect(events[0]).toMatchObject({ type: "move-rejected", invalidWords: [{ display: "BRO" }] });
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.players[0].rack).toHaveLength(7);
    expect(state.lastRejection?.invalidWords[0].key).toBe("BRO");
  });

  it("accepts the play when the majority approves", () => {
    let s = rejected().state;
    s = act(s, { type: "dispute", playerId: "p1" }).state;
    expect(s.status).toBe("disputing");
    s = act(s, { type: "vote", playerId: "p2", approve: true }).state;
    const { state, events } = act(s, { type: "vote", playerId: "p3", approve: true });
    expect(events[0]).toMatchObject({ type: "dispute-resolved", approved: true, words: [{ key: "BRO" }] });
    expect(state.status).toBe("playing");
    expect(state.players[0].score).toBeGreaterThan(0);
    const move = state.moves.at(-1)!;
    expect(move.type === "play" && move.disputed && move.words[0].sources).toEqual(["dispute"]);
    expect(state.players[state.currentPlayerIndex].id).toBe("p2");
  });

  it("loses the turn when the vote ties or fails", () => {
    let s = rejected().state;
    s = act(s, { type: "dispute", playerId: "p1" }).state;
    s = act(s, { type: "vote", playerId: "p2", approve: true }).state;
    const { state, events } = act(s, { type: "vote", playerId: "p3", approve: false });
    expect(events[0]).toMatchObject({ type: "dispute-resolved", approved: false });
    expect(state.players[0].score).toBe(0);
    expect(state.moves.at(-1)).toMatchObject({ type: "pass", reason: "failed-dispute" });
    expect(state.players[state.currentPlayerIndex].id).toBe("p2");
  });

  it("keeps the turn on a failed dispute when the penalty is off", () => {
    let s = rejected(["p1", "p2"], { failedDisputePenalty: "none" }).state;
    s = act(s, { type: "dispute", playerId: "p1" }).state;
    const { state } = act(s, { type: "vote", playerId: "p2", approve: false });
    expect(state.players[state.currentPlayerIndex].id).toBe("p1");
  });

  it("resolves with the votes cast when the deadline passes", () => {
    let s = rejected().state;
    s = act(s, { type: "dispute", playerId: "p1" }).state;
    s = act(s, { type: "vote", playerId: "p2", approve: true }).state;
    const early = applyAction(s, { type: "resolveDispute" }, ctx());
    expect(!early.ok && early.error.code).toBe("not-expired");
    const { events } = act(s, { type: "resolveDispute" }, ctx({ now: NOW + 30_000 }));
    expect(events[0]).toMatchObject({ type: "dispute-resolved", approved: true });
  });

  it("does not let the disputer vote or others play during a vote", () => {
    let s = rejected().state;
    s = act(s, { type: "dispute", playerId: "p1" }).state;
    const own = applyAction(s, { type: "vote", playerId: "p1", approve: true }, ctx());
    expect(!own.ok && own.error.code).toBe("not-a-voter");
    const pass = applyAction(s, { type: "pass", playerId: "p1" }, ctx());
    expect(!pass.ok && pass.error.code).toBe("disputing");
  });

  it("accepts Brabbelboek words, unless the flag is off", () => {
    const s = newGame();
    setRack(s, "p1", ["B", "R", "O", "E", "E", "E", "E"]);
    const placements = word(s, "p1", ["B", "R", "O"], { row: 7, col: 6 }, "H");
    const brabbelboek = new Set(["BRO"]);
    const on = act(s, { type: "play", playerId: "p1", placements }, ctx({ brabbelboek }));
    expect(on.events[0]).toMatchObject({ type: "move-played" });

    const off = newGame(["p1", "p2"], { features: { brabbelboek: false } });
    setRack(off, "p1", ["B", "R", "O", "E", "E", "E", "E"]);
    const r = act(off, { type: "play", playerId: "p1", placements }, ctx({ brabbelboek }));
    expect(r.events[0]).toMatchObject({ type: "move-rejected" });
  });
});

describe("Brabbelboek: one word per player, chosen after the game", () => {
  const cand = (key: string, playerId: string) => ({ key, display: key, playerId });

  /** Everyone passes twice: the game ends without moves. */
  function endByPassing(s: GameState, context = ctx()): { state: GameState; events: GameEvent[] } {
    const events: GameEvent[] = [];
    while (s.status === "playing") {
      const r = act(s, { type: "pass", playerId: s.players[s.currentPlayerIndex].id }, context);
      s = r.state;
      events.push(...r.events);
    }
    return { state: s, events };
  }

  function withCandidates(players: string[], candidates: ReturnType<typeof cand>[], settings: SettingsInput = {}) {
    const s = newGame(players, settings);
    s.brabbelCandidates = candidates;
    return s;
  }

  it("turns an approved dispute into a candidate, not straight into the book", () => {
    let s = newGame(["p1", "p2"]);
    setRack(s, "p1", ["B", "R", "O", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["B", "R", "O"], { row: 7, col: 6 }, "H") }).state;
    s = act(s, { type: "dispute", playerId: "p1" }).state;
    const { state, events } = act(s, { type: "vote", playerId: "p2", approve: true });
    expect(state.brabbelCandidates).toEqual([cand("BRO", "p1")]);
    expect(events.some((e) => e.type === "brabbel-chosen")).toBe(false);
  });

  it("allows only one approved dispute per player per game", () => {
    let s = newGame(["p1", "p2"]);
    s.brabbelCandidates = [cand("XYZ", "p1")];
    setRack(s, "p1", ["B", "R", "O", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["B", "R", "O"], { row: 7, col: 6 }, "H") }).state;
    const r = applyAction(s, { type: "dispute", playerId: "p1" }, ctx());
    expect(!r.ok && r.error.code).toBe("dispute-used");
  });

  it("accepts this game's approved words for everyone", () => {
    let s = withCandidates(["p1", "p2"], [cand("BRO", "p2")]);
    setRack(s, "p1", ["B", "R", "O", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["B", "R", "O"], { row: 7, col: 6 }, "H") }).state;
    expect(s.moves[0]).toMatchObject({ type: "play", words: [{ key: "BRO", sources: ["dispute"] }] });
  });

  it("adds a single candidate without a vote", () => {
    const { state, events } = endByPassing(withCandidates(["p1", "p2"], [cand("BRO", "p1")]));
    expect(events.at(-1)).toMatchObject({ type: "brabbel-chosen", word: cand("BRO", "p1"), byLot: false });
    expect(state.brabbelVote?.winner).toBe("BRO");
  });

  it("lets the human players vote; most votes wins", () => {
    let s = endByPassing(withCandidates(["p1", "p2", "bot:easy:3"], [cand("BRO", "p1"), cand("FLOEP", "p2")])).state;
    expect(s.brabbelVote).toMatchObject({ options: ["BRO", "FLOEP"], round: 1, voters: ["p1", "p2"], winner: null });
    const bot = applyAction(s, { type: "brabbelVote", playerId: "bot:easy:3", key: "BRO" }, ctx());
    expect(!bot.ok && bot.error.code).toBe("not-a-voter");
    s = act(s, { type: "brabbelVote", playerId: "p1", key: "FLOEP" }).state;
    const again = applyAction(s, { type: "brabbelVote", playerId: "p1", key: "BRO" }, ctx());
    expect(!again.ok && again.error.code).toBe("already-voted");
    const { state, events } = act(s, { type: "brabbelVote", playerId: "p2", key: "FLOEP" });
    expect(events).toEqual([{ type: "brabbel-chosen", word: cand("FLOEP", "p2"), byLot: false }]);
    expect(state.brabbelVote?.winner).toBe("FLOEP");
  });

  it("breaks a tie with a second vote between the tied words, then by lot", () => {
    let s = endByPassing(withCandidates(["p1", "p2", "p3", "p4"], [cand("AA", "p1"), cand("BB", "p2"), cand("CC", "p3")])).state;
    s = act(s, { type: "brabbelVote", playerId: "p1", key: "AA" }).state;
    s = act(s, { type: "brabbelVote", playerId: "p2", key: "AA" }).state;
    s = act(s, { type: "brabbelVote", playerId: "p3", key: "BB" }).state;
    const tie = act(s, { type: "brabbelVote", playerId: "p4", key: "BB" });
    expect(tie.events).toEqual([{ type: "brabbel-vote-started", options: ["AA", "BB"], round: 2 }]);
    s = tie.state;
    expect(s.brabbelVote).toMatchObject({ round: 2, votes: {}, winner: null });
    const out = applyAction(s, { type: "brabbelVote", playerId: "p1", key: "CC" }, ctx());
    expect(!out.ok && out.error.code).toBe("unknown-option");

    s = act(s, { type: "brabbelVote", playerId: "p1", key: "AA" }).state;
    s = act(s, { type: "brabbelVote", playerId: "p2", key: "BB" }).state;
    s = act(s, { type: "brabbelVote", playerId: "p3", key: "AA" }).state;
    const { state, events } = act(s, { type: "brabbelVote", playerId: "p4", key: "BB" });
    expect(events[0]).toMatchObject({ type: "brabbel-chosen", byLot: true });
    expect(["AA", "BB"]).toContain(state.brabbelVote?.winner);
  });

  it("decides with the votes cast once the deadline passes", () => {
    let s = endByPassing(withCandidates(["p1", "p2"], [cand("AA", "p1"), cand("BB", "p2")], { turnSeconds: 120 })).state;
    expect(s.brabbelVote?.deadline).toBe(NOW + 60_000);
    s = act(s, { type: "brabbelVote", playerId: "p2", key: "BB" }).state;
    const early = applyAction(s, { type: "resolveBrabbelVote" }, ctx());
    expect(!early.ok && early.error.code).toBe("not-expired");
    const { events } = act(s, { type: "resolveBrabbelVote" }, ctx({ now: NOW + 60_000 }));
    expect(events[0]).toMatchObject({ type: "brabbel-chosen", word: { key: "BB" } });
  });

  it("skips the vote when the Brabbelboek is off, and still refuses moves after the game", () => {
    const { state, events } = endByPassing(withCandidates(["p1", "p2"], [cand("AA", "p1"), cand("BB", "p2")], { features: { brabbelboek: false } }));
    expect(state.brabbelVote ?? null).toBeNull();
    expect(events.some((e) => e.type.startsWith("brabbel"))).toBe(false);
    const r = applyAction(state, { type: "pass", playerId: "p1" }, ctx());
    expect(!r.ok && r.error.code).toBe("game-ended");
  });
});

describe("mix mode (old games with language: \"mix\")", () => {
  function setup(bonus: number) {
    let s = newGame(["p1", "p2"], { language: "mix", features: { bilingualBonus: bonus } });
    setRack(s, "p1", ["C", "A", "T", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["C", "A", "T"], { row: 7, col: 6 }, "H") }).state;
    setRack(s, "p2", ["E", "N", "O", "O", "O", "O", "O"]);
    return act(s, { type: "play", playerId: "p2", placements: word(s, "p2", ["E", "N"], { row: 8, col: 8 }, "H") }).state;
  }

  it("accepts words from both languages", () => {
    const s = setup(0);
    // NL+EN share a bag with averaged points: C (5+3)/2=4, A 1, T (2+1)/2=2. CAT: (4+1+2)×2
    expect(s.players[0].score).toBe(14);
    // EN: E1×2 (DL) + N1 = 3, TE: T2 + E1×2 = 4
    expect(s.players[1].score).toBe(7);
  });

  it("adds the bilingual bonus when the flag is on", () => {
    expect(setup(10).players[1].score).toBe(17);
  });
});

describe("languages", () => {
  it("maps the old language setting", () => {
    expect(languagesOf({ languages: [], language: "mix" })).toEqual(["nl", "en"]);
    expect(languagesOf({ languages: undefined as never, language: "en" })).toEqual(["en"]);
    expect(resolveSettings({ language: "mix" }).languages).toEqual(["nl", "en"]);
  });

  it("sorts, deduplicates and validates", () => {
    expect(resolveSettings({ languages: ["sv", "nl", "sv"] }).languages).toEqual(["nl", "sv"]);
    expect(() => resolveSettings({ languages: [] as never })).not.toThrow(); // falls back to Dutch
    expect(() => resolveSettings({ languages: ["ja", "nl"] })).toThrow();
    expect(() => resolveSettings({ languages: ["xx" as never] })).toThrow();
  });

  it("merges the bags of several languages, keeping special tiles", () => {
    const set = tileSetFor(["nl", "sv", "de"]);
    for (const letter of ["IJ", "Å", "Ä", "Ö", "Q"]) expect(set.letters[letter]?.count, letter).toBeGreaterThanOrEqual(1);
    expect(alphabetFor(["nl", "sv"])).toContain("Å");
    const all = createGame({ playerIds: ["a", "b"], settings: { languages: [...LATIN_LANGUAGES] }, seed: 1, now: NOW });
    expect(all.bag.length + 14).toBeGreaterThan(90);
  });

  it("checks every chosen dictionary", () => {
    let s = newGame(["p1", "p2"], { languages: ["de", "fr"], features: { bilingualBonus: 10 } });
    setRack(s, "p1", ["C", "H", "A", "T", "Z", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["C", "H", "A", "T"], { row: 7, col: 7 }, "H") }).state;
    expect(s.moves[0]).toMatchObject({ type: "play", words: [{ key: "CHAT", sources: ["fr"] }] });
    // KATZE needs the German list.
    setRack(s, "p2", ["K", "A", "Z", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p2", placements: word(s, "p2", ["K", "A"], { row: 5, col: 10 }, "V").concat(word(s, "p2", ["Z", "E"], { row: 8, col: 10 }, "V")) }).state;
    expect(s.moves[1]).toMatchObject({ type: "play", words: [{ key: "KATZE", sources: ["de"] }] });
  });

  it("gives the multi-language bonus for words from two languages", () => {
    const words = (sources: WordSource[][]) => sources.map((s) => ({ word: {} as never, sources: s, valid: true }));
    const settings = resolveSettings({ languages: ["de", "fr", "it"], features: { bilingualBonus: 10 } });
    expect(bilingualBonus(words([["de"], ["fr"]]), settings)).toBe(10);
    expect(bilingualBonus(words([["de", "fr"], ["fr"]]), settings)).toBe(0);
    expect(bilingualBonus(words([["de"], ["brabbel"]]), settings)).toBe(0);
    expect(bilingualBonus(words([["de"], ["fr"]]), resolveSettings({ languages: ["de"], features: { bilingualBonus: 10 } }))).toBe(0);
  });

  it("plays Japanese with hiragana tiles", () => {
    let s = newGame(["p1", "p2"], { languages: ["ja"] });
    const all = [...s.bag, ...s.players.flatMap((p) => p.rack)];
    expect(all.filter((t) => t.letter !== null).every((t) => romajiFor(t.letter) !== null)).toBe(true);
    // がっこう is written with a normal-size つ.
    setRack(s, "p1", ["が", "つ", "こ", "う", "ね", "い", "い"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["が", "つ", "こ", "う"], { row: 7, col: 6 }, "H") }).state;
    expect(s.moves[0]).toMatchObject({ type: "play", words: [{ key: "がつこう", display: "がつこう", sources: ["ja"] }] });
    // Latin letters are no option for a Japanese blank.
    expect(alphabetFor(["ja"])).not.toContain("A");
  });
});

describe("player view", () => {
  it("hides the bag and other racks", () => {
    const s = newGame();
    const view = viewForPlayer(s, "p1");
    expect("bag" in view).toBe(false);
    expect("rngState" in view).toBe(false);
    expect(view.bagCount).toBe(s.bag.length);
    expect(view.players[0].rack).toHaveLength(7);
    expect(view.players[1].rack).toBeUndefined();
    expect(view.players[1].rackCount).toBe(7);
  });
});
