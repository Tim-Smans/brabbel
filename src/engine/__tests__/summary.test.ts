import { describe, expect, it } from "vitest";
import { summarizeGame } from "..";
import { act, newGame, setRack, word } from "./helpers";

describe("summarizeGame", () => {
  it("collects per-player stats of a finished game", () => {
    let s = newGame();
    setRack(s, "p1", ["B", "A", "N", "A", "N", "E", "N"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", [..."BANANEN"], { row: 7, col: 4 }, "H") }).state;
    setRack(s, "p2", ["S", "E", "E", "E", "E", "E", "E"]);
    // "AS" down from the A at (7,5)
    s = act(s, { type: "play", playerId: "p2", placements: word(s, "p2", ["S"], { row: 8, col: 5 }, "V") }).state;
    s = act(s, { type: "resign", playerId: "p2" }).state;

    const [p1, p2] = summarizeGame(s);
    expect(p1).toMatchObject({ rank: 1, bingos: 1, bestMove: 68, bestMoveWords: "BANANEN", longestWord: "BANANEN", wordsPlayed: 1, resigned: false });
    expect(p2).toMatchObject({ rank: 2, bingos: 0, bestMoveWords: "AS", longestWord: "AS", resigned: true });
  });

  it("counts the IJ tile as one letter for the longest word", () => {
    let s = newGame();
    setRack(s, "p1", ["IJ", "S", "E", "E", "E", "E", "E"]);
    s = act(s, { type: "play", playerId: "p1", placements: word(s, "p1", ["IJ", "S"], { row: 7, col: 7 }, "H") }).state;
    s = act(s, { type: "resign", playerId: "p2" }).state;
    expect(summarizeGame(s)[0].longestWord).toBe("IJS");
  });
});
