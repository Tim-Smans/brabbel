import Link from "next/link";
import { TileFace } from "@/components/game/Tile";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 p-8 text-center">
      <div className="flex gap-2" style={{ fontSize: 40 }}>
        {["O", "E", "P", "S"].map((l, i) => (
          <span key={i} className="h-16 w-16" style={{ transform: `rotate(${[-6, 4, -3, 7][i]}deg)` }}>
            <TileFace letter={l} points={[1, 1, 3, 2][i]} />
          </span>
        ))}
      </div>
      <div>
        <h1 className="font-display text-3xl">Dit woord staat niet in ons woordenboek</h1>
        <p className="mt-2 text-cream/60">De lobby, het spel of de speler die je zoekt bestaat niet (meer).</p>
      </div>
      <Link href="/" className="rounded-2xl bg-sun px-6 py-3 font-display text-lg font-semibold text-ink-950 hover:brightness-110">
        Terug naar start
      </Link>
    </main>
  );
}
