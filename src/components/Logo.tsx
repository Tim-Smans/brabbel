const LETTERS: [string, number][] = [
  ["B", 3],
  ["R", 2],
  ["A", 1],
  ["B", 3],
  ["B", 3],
  ["E", 1],
  ["L", 3],
];

/** "BRABBEL" in tiles, slightly wobbling like someone talking. */
export function Logo({ size = 56 }: { size?: number }) {
  return (
    <div className="flex gap-1.5" aria-label="Brabbel" role="img">
      {LETTERS.map(([letter, points], i) => (
        <span
          key={i}
          className="tile"
          style={{
            width: size,
            height: size,
            fontSize: size * 0.6,
            transform: `rotate(${[-4, 3, -2, 4, -3, 2, -5][i]}deg) translateY(${i % 2 ? 3 : -2}px)`,
          }}
          aria-hidden
        >
          {letter}
          <sub>{points}</sub>
        </span>
      ))}
    </div>
  );
}
