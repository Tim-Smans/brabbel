import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyAction, chooseBotAction, createGame, createLexicon, generateMoves, pendingBotVotes, rankMoves, Trie, type GameState } from "..";
import { act, ctx, newGame, setRack, word } from "./helpers";

const small = (words: string[]) => Trie.fromSortedKeys([...new Set(words.map((w) => w.toUpperCase()))].sort());

describe("Trie", () => {
  it("finds words and prefixes", () => {
    const trie = small(["kat", "katten", "kast", "as"]);
    expect(trie.has("KAT")).toBe(true);
    expect(trie.has("KATTEN")).toBe(true);
    expect(trie.has("KA")).toBe(false);
    expect(trie.has("HOND")).toBe(false);
    expect(trie.child(0, "K")).toBeGreaterThan(0);
  });
});

describe("generateMoves", () => {
  const trie = small(["kat", "kast", "as", "ta", "at"]);
  const isWord = (k: string) => trie.has(k);

  it("only plays through the start square on an empty board", () => {
    const s = newGame();
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    const moves = generateMoves(s, s.players[0].rack, [trie], isWord);
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) expect(m.some((p) => p.row === 7 && p.col === 7)).toBe(true);
  });

  it("builds on tiles already on the board and respects cross words", () => {
    let s = newGame();
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["K", "A", "T"], { row: 7, col: 6 }, "H") }).state;
    setRack(s, "p2", ["S", "A", "E", "E", "E", "E", "E"]);
    const moves = rankMoves(s, "p2", { lexicon: createLexicon({ nl: ["kat", "kast", "as", "ta", "at"] }), tries: { nl: trie }, random: Math.random });
    expect(moves.length).toBeGreaterThan(0);
    // Every generated move must be accepted by the engine.
    for (const m of moves) {
      const r = applyAction(s, { type: "play", playerId: "p2", placements: m.placements }, ctx({ lexicon: createLexicon({ nl: ["kat", "kast", "as", "ta", "at"] }) }));
      expect(r.ok && r.events[0].type).toBe("move-played");
    }
  });

  it("uses blanks", () => {
    const s = newGame();
    setRack(s, "p1", [null, "A", "T", "E", "E", "E", "E"]);
    const moves = generateMoves(s, s.players[0].rack, [trie], isWord);
    expect(moves.some((m) => m.some((p) => p.blankLetter === "K"))).toBe(true);
  });
});

describe("bot votes", () => {
  it("approves words that exist in the other dictionary", () => {
    let s = newGame(["p1", "bot:hard:1"]);
    setRack(s, "p1", ["C", "A", "T", "S", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["C", "A", "T", "S"], { row: 7, col: 7 }, "H") }).state;
    s = act(s, { type: "dispute", playerId: "p1" }).state;
    const votes = pendingBotVotes(s, ctx());
    expect(votes).toEqual([{ type: "vote", playerId: "bot:hard:1", approve: true }]);
  });
});

describe("full bot game on the real Dutch word list", () => {
  const keys = readFileSync(join(process.cwd(), "data", "words", "nl.txt"), "utf8").split("\n").filter(Boolean);
  const trie = Trie.fromSortedKeys(keys);
  const lexicon = createLexicon({ nl: keys }, { normalized: true });

  it(
    "plays a complete legal game",
    () => {
      let state: GameState = createGame({ playerIds: ["bot:hard:1", "bot:easy:2"], settings: { turnSeconds: 0 }, seed: 1234, now: 0 });
      let seed = 99;
      const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      let turns = 0;
      let slowest = 0;
      while (state.status === "playing" && turns < 200) {
        const id = state.players[state.currentPlayerIndex].id;
        const t0 = performance.now();
        const action = chooseBotAction(state, id, { lexicon, tries: { nl: trie }, random });
        slowest = Math.max(slowest, performance.now() - t0);
        const result = applyAction(state, action, { now: 0, lexicon });
        expect(result.ok).toBe(true);
        if (!result.ok) break;
        expect(result.events.some((e) => e.type === "move-rejected")).toBe(false);
        state = result.state;
        turns++;
      }
      expect(state.status).toBe("ended");
      const hard = state.players.find((p) => p.id === "bot:hard:1")!;
      console.log(`bot game: ${turns} turns, slowest move ${Math.round(slowest)} ms, scores ${state.players.map((p) => `${p.id}=${p.score}`).join(" ")}`);
      expect(hard.score).toBeGreaterThan(150);
    },
    60_000,
  );
});
