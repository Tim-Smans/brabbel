import { describe, expect, it } from "vitest";
import { applyAction, createGame, LAYOUTS, normalizeWord, standings, viewForPlayer } from "..";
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

  it("ends when all but one player resigned", () => {
    const s = newGame(["p1", "p2", "p3"]);
    const r1 = act(s, { type: "resign", playerId: "p1" });
    expect(r1.state.status).toBe("playing");
    expect(r1.state.players[r1.state.currentPlayerIndex].id).toBe("p2");
    const r2 = act(r1.state, { type: "resign", playerId: "p3" });
    expect(r2.state.status).toBe("ended");
    expect(r2.state.winnerIds).toEqual(["p2"]);
    expect(standings(r2.state).map((x) => x.playerId)[0]).toBe("p2");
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

describe("mix mode", () => {
  function setup(bonus: number) {
    let s = newGame(["p1", "p2"], { language: "mix", features: { bilingualBonus: bonus } });
    setRack(s, "p1", ["C", "A", "T", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["C", "A", "T"], { row: 7, col: 6 }, "H") }).state;
    setRack(s, "p2", ["E", "N", "O", "O", "O", "O", "O"]);
    return act(s, { type: "play", playerId: "p2", placements: word(s, "p2", ["E", "N"], { row: 8, col: 8 }, "H") }).state;
  }

  it("accepts words from both languages", () => {
    const s = setup(0);
    // CAT: (5+1+2)×2
    expect(s.players[0].score).toBe(16);
    // EN: E1×2 (DL) + N1 = 3, TE: T2 + E1×2 = 4
    expect(s.players[1].score).toBe(7);
  });

  it("adds the bilingual bonus when the flag is on", () => {
    expect(setup(10).players[1].score).toBe(17);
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
