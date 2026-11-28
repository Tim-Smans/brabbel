import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Avatar, Header } from "@/components/Header";
import { profileStats } from "@/lib/stats";

export default function ProfilePage({ params }: PageProps<"/u/[username]">) {
  return (
    <main className="flex flex-1 flex-col">
      <Header />
      <div className="flex flex-1 justify-center p-8">
        <Suspense fallback={<p className="text-cream/50">Profiel laden…</p>}>
          <Profile params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function Profile({ params }: { params: PageProps<"/u/[username]">["params"] }) {
  const { username } = await params;
  const stats = await profileStats(decodeURIComponent(username));
  if (!stats) notFound();
  const { profile } = stats;
  const winRate = stats.games ? Math.round((stats.wins / stats.games) * 100) : 0;
  const unlocked = stats.achievements.filter((a) => a.unlocked).length;

  return (
    <div className="flex w-full max-w-4xl flex-col gap-8">
      <div className="flex items-center justify-between rounded-3xl bg-ink-800/80 p-6 shadow-xl ring-1 ring-white/5">
        <div className="flex items-center gap-5">
          <Avatar url={profile.avatarUrl} name={profile.displayName} size={72} />
          <div>
            <h1 className="font-display text-4xl">{profile.displayName}</h1>
            <p className="text-cream/60">@{profile.username}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-sm text-cream/60">Brabbel-rating</p>
          <p className="font-display text-5xl text-sun">{stats.rating ?? "—"}</p>
        </div>
      </div>

      {stats.games === 0 ? (
        <p className="text-center text-cream/60">Nog geen online spellen uitgespeeld.</p>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-3">
            <Stat label="Gespeeld" value={stats.games} />
            <Stat label="Gewonnen" value={`${stats.wins}`} sub={`${winRate}%`} />
            <Stat label="Gem. score" value={stats.avgScore} />
            <Stat label="Hoogste score" value={stats.highScore} />
            <Stat label="Beste zet" value={stats.bestMove?.score ?? 0} sub={stats.bestMove?.words} />
            <Stat label="Langste woord" value={stats.longestWord ?? "—"} small />
            <Stat label="Bingo's" value={stats.bingos} />
            <Stat label="In Brabbelboek" value={stats.brabbelWords.length} sub={stats.brabbelWords.slice(0, 3).join(", ")} />
          </div>

          <section>
            <h2 className="mb-3 font-display text-2xl">
              Achievements <span className="text-base text-cream/50">{unlocked}/{stats.achievements.length}</span>
            </h2>
            <div className="grid grid-cols-3 gap-3">
              {stats.achievements.map((a) => (
                <div
                  key={a.id}
                  className={`flex items-center gap-3 rounded-2xl p-3 ${a.unlocked ? "bg-sun/10 ring-1 ring-sun/40" : "bg-ink-800/50 opacity-50 grayscale"}`}
                >
                  <span className="text-3xl">{a.icon}</span>
                  <span>
                    <span className="block font-display">{a.title}</span>
                    <span className="text-xs text-cream/60">{a.description}</span>
                  </span>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-2 gap-6">
            <section>
              <h2 className="mb-3 font-display text-2xl">Tegen wie?</h2>
              <ul className="flex flex-col gap-2">
                {stats.headToHead.map((h) => (
                  <li key={h.opponent.id}>
                    <Link
                      href={`/u/${h.opponent.username}`}
                      className="flex items-center justify-between rounded-2xl bg-ink-800/70 px-4 py-2 transition hover:bg-ink-700"
                    >
                      <span className="flex items-center gap-3">
                        <Avatar url={h.opponent.avatarUrl} name={h.opponent.displayName} size={30} />
                        {h.opponent.displayName}
                      </span>
                      <span className="font-display tabular-nums">
                        <span className="text-mint">{h.wins}</span>
                        <span className="text-cream/40"> – </span>
                        <span className="text-coral">{h.losses}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h2 className="mb-3 font-display text-2xl">Laatste spellen</h2>
              <ul className="flex flex-col gap-2">
                {stats.recent.map((g) => (
                  <li key={g.gameId}>
                    <Link
                      href={`/game/${g.gameId}/replay`}
                      className="flex items-center justify-between rounded-2xl bg-ink-800/70 px-4 py-2 transition hover:bg-ink-700"
                    >
                      <span>
                        <span className={`mr-2 font-display ${g.rank === 1 ? "text-sun" : "text-cream/60"}`}>
                          {g.rank === 1 ? "🏆 1e" : `${g.rank}e`}
                        </span>
                        <span className="tabular-nums">{g.score}</span>
                        <span className="text-sm text-cream/50"> vs {g.opponents.map((o) => `${o.name} ${o.score}`).join(", ")}</span>
                      </span>
                      {g.ratingDelta !== null && (
                        <span className={`text-sm tabular-nums ${g.ratingDelta >= 0 ? "text-mint" : "text-coral"}`}>
                          {g.ratingDelta >= 0 ? "+" : ""}
                          {g.ratingDelta}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub, small }: { label: string; value: string | number; sub?: string | null; small?: boolean }) {
  return (
    <div className="rounded-2xl bg-ink-800/70 p-4 ring-1 ring-white/5">
      <p className="text-xs text-cream/60">{label}</p>
      <p className={`font-display tabular-nums ${small ? "truncate text-xl" : "text-3xl"}`}>{value}</p>
      {sub && <p className="truncate text-xs text-cream/50">{sub}</p>}
    </div>
  );
}
