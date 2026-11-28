import Link from "next/link";
import { Suspense } from "react";
import { Avatar, Header } from "@/components/Header";
import { leaderboard } from "@/lib/stats";

export default function LeaderboardPage() {
  return (
    <main className="flex flex-1 flex-col">
      <Header />
      <div className="flex flex-1 justify-center p-8">
        <div className="flex w-full max-w-2xl flex-col gap-6">
          <div>
            <h1 className="font-display text-4xl">Ranglijst</h1>
            <p className="text-sm text-cream/60">
              Iedereen start op 1000. Winnen van sterke spelers levert meer op; je rating wordt zekerder naarmate je meer speelt.
            </p>
          </div>
          <Suspense fallback={<p className="text-cream/50">Laden…</p>}>
            <Table />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function Table() {
  const rows = await leaderboard();
  if (rows.length === 0) return <p className="text-cream/60">Nog geen uitgespeelde online spellen.</p>;
  const medals = ["🥇", "🥈", "🥉"];
  return (
    <ol className="flex flex-col gap-2">
      {rows.map((r, i) => (
        <li key={r.player.id}>
          <Link
            href={`/u/${r.player.username}`}
            className={`flex items-center justify-between rounded-2xl px-5 py-3 transition hover:bg-ink-700 ${i === 0 ? "bg-sun/15 ring-1 ring-sun/50" : "bg-ink-800/70"}`}
          >
            <span className="flex items-center gap-4">
              <span className="w-8 text-center font-display text-xl text-cream/60">{medals[i] ?? i + 1}</span>
              <Avatar url={r.player.avatarUrl} name={r.player.displayName} />
              <span>
                <span className="block font-display text-lg">{r.player.displayName}</span>
                <span className="text-xs text-cream/50">
                  {r.games} gespeeld · {r.wins} gewonnen
                </span>
              </span>
            </span>
            <span className="font-display text-3xl tabular-nums text-sun">{r.rating}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
