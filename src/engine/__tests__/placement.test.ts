import { describe, expect, it } from "vitest";
import { applyAction, previewPlay } from "..";
import { act, ctx, newGame, setRack, word } from "./helpers";

describe("placement rules", () => {
  it("scores the first word with the centre double word", () => {
    const s = newGame();
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    const { state, events } = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["K", "A", "T"], { row: 7, col: 6 }, "H") });
    // K3 + A1 + T2 = 6, ×2 for the centre square
    expect(state.players[0].score).toBe(12);
    expect(state.players[0].rack).toHaveLength(7);
    expect(state.currentPlayerIndex).toBe(1);
    expect(events[0]).toMatchObject({ type: "move-played", move: { type: "play", score: 12 } });
  });

  it("requires the first word to cover the start square", () => {
    const s = newGame();
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    const r = applyAction(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["K", "A", "T"], { row: 0, col: 0 }, "H") }, ctx());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("must-cover-start");
  });

  it("rejects a single letter as first move", () => {
    const s = newGame();
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    const r = applyAction(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["K"], { row: 7, col: 7 }, "H") }, ctx());
    expect(!r.ok && r.error.code).toBe("too-short");
  });

  it("rejects tiles that are not in one line", () => {
    const s = newGame();
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    const [k, a] = word(s, "p1", ["K", "A"], { row: 7, col: 7 }, "H");
    const r = applyAction(s, { type: "play", playerId: "p1", placements: [k, { ...a, row: 8, col: 8 }] }, ctx());
    expect(!r.ok && r.error.code).toBe("not-in-line");
  });

  it("rejects gaps", () => {
    const s = newGame();
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    const [k, a] = word(s, "p1", ["K", "A"], { row: 7, col: 7 }, "H");
    const r = applyAction(s, { type: "play", playerId: "p1", placements: [k, { ...a, col: 9 }] }, ctx());
    expect(!r.ok && r.error.code).toBe("gap");
  });

  it("rejects tiles from someone else's rack and playing out of turn", () => {
    const s = newGame();
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    setRack(s, "p2", ["K", "A", "T", "E", "E", "E", "E"]);
    const theirs = word(s, "p2", ["K", "A", "T"], { row: 7, col: 6 }, "H");
    const r1 = applyAction(s, { type: "play", playerId: "p1", placements: theirs }, ctx());
    expect(!r1.ok && r1.error.code).toBe("tile-not-in-rack");
    const r2 = applyAction(s, { type: "play", playerId: "p2", placements: theirs }, ctx());
    expect(!r2.ok && r2.error.code).toBe("not-your-turn");
  });

  it("requires later words to connect, and counts premiums only once", () => {
    let s = newGame();
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["K", "A", "T"], { row: 7, col: 6 }, "H") }).state;

    setRack(s, "p2", ["A", "S", "E", "E", "E", "E", "E"]);
    const far = applyAction(s, { type: "play", playerId: "p2", placements: word(s, "p2", ["A", "S"], { row: 0, col: 0 }, "H") }, ctx());
    expect(!far.ok && far.error.code).toBe("not-connected");

    // S under the A: forms "AS" vertically. A lies on the (used) centre DW, so no multiplier.
    const r = act(s, { type: "play", playerId: "p2", placements: word(s, "p2", ["S"], { row: 8, col: 7 }, "V") });
    expect(r.state.players[1].score).toBe(3);
    const move = r.state.moves.at(-1)!;
    expect(move.type === "play" && move.words.map((w) => w.display)).toEqual(["AS"]);
  });

  it("finds cross words", () => {
    let s = newGame(["p1", "p2"], { language: "mix", features: { bilingualBonus: 10 } });
    setRack(s, "p1", ["C", "A", "T", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["C", "A", "T"], { row: 7, col: 6 }, "H") }).state;
    setRack(s, "p2", ["E", "N", "O", "O", "O", "O", "O"]);
    const r = act(s, { type: "play", playerId: "p2", placements: word(s, "p2", ["E", "N"], { row: 8, col: 8 }, "H") });
    const move = r.state.moves.at(-1)!;
    expect(move.type === "play" && move.words.map((w) => w.display).sort()).toEqual(["EN", "TE"]);
  });

  it("gives blanks zero points", () => {
    const s = newGame();
    setRack(s, "p1", ["K", null, "T", "E", "E", "E", "E"]);
    const r = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["K", "A", "T"], { row: 7, col: 6 }, "H", { 1: "A" }) });
    expect(r.state.players[0].score).toBe(10);
  });

  it("requires a letter for blanks", () => {
    const s = newGame();
    setRack(s, "p1", ["K", null, "T", "E", "E", "E", "E"]);
    const placements = word(s, "p1", ["K", "A", "T"], { row: 7, col: 6 }, "H", { 1: "A" });
    delete placements[1].blankLetter;
    const r = applyAction(s, { type: "play", playerId: "p1", placements }, ctx());
    expect(!r.ok && r.error.code).toBe("blank-letter");
  });

  it("adds the bingo bonus when all rack tiles are used", () => {
    const s = newGame();
    setRack(s, "p1", ["B", "A", "N", "A", "N", "E", "N"]);
    const r = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", [..."BANANEN"], { row: 7, col: 4 }, "H") });
    // 9 points ×2 (centre) + 50
    expect(r.state.players[0].score).toBe(68);
  });

  it("previews a score without changing the state", () => {
    const s = newGame();
    setRack(s, "p1", ["K", "A", "T", "E", "E", "E", "E"]);
    const preview = previewPlay(s, "p1", word(s, "p1", ["K", "A", "T"], { row: 7, col: 6 }, "H"), ctx());
    expect(preview.ok && preview.value.score).toBe(12);
    expect(s.board.every((c) => c === null)).toBe(true);
  });
});

describe("IJ tile", () => {
  it("plays IJS with the IJ tile", () => {
    const s = newGame();
    setRack(s, "p1", ["IJ", "S", "E", "E", "E", "E", "E"]);
    const r = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["IJ", "S"], { row: 7, col: 7 }, "H") });
    // IJ4 + S2 = 6, ×2
    expect(r.state.players[0].score).toBe(12);
    const move = r.state.moves[0];
    expect(move.type === "play" && move.words[0].display).toBe("IJS");
  });

  it("does not accept I + J as the IJ in Dutch", () => {
    const s = newGame();
    setRack(s, "p1", ["I", "J", "S", "E", "E", "E", "E"]);
    const r = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["I", "J", "S"], { row: 7, col: 7 }, "H") });
    expect(r.events[0]).toMatchObject({ type: "move-rejected" });
  });
});
