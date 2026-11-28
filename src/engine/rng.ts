/**
 * Seeded PRNG (mulberry32). The state lives in GameState so that every shuffle
 * is reproducible, which makes replays and tests deterministic.
 */
export function nextRandom(state: number): [value: number, nextState: number] {
  const t = (state + 0x6d2b79f5) | 0;
  let r = Math.imul(t ^ (t >>> 15), 1 | t);
  r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
  return [((r ^ (r >>> 14)) >>> 0) / 4294967296, t];
}

/** Fisher–Yates shuffle in place. Returns the new RNG state. */
export function shuffleInPlace<T>(items: T[], state: number): number {
  let s = state;
  for (let i = items.length - 1; i > 0; i--) {
    const [r, next] = nextRandom(s);
    s = next;
    const j = Math.floor(r * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return s;
}
