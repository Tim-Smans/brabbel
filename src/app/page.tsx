import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { createLobbyAction, goToLobbyAction } from "@/app/lobby/actions";
import { Avatar } from "@/components/Avatar";
import { Header } from "@/components/Header";
import { Logo } from "@/components/Logo";
import { getCurrentUser } from "@/lib/auth";
import { listGamesFor } from "@/lib/games";
import { friendsOverview } from "@/lib/social";
import { FriendsStrip } from "@/components/social/FriendsStrip";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <Header hideLogo />
      <div className="flex flex-1 flex-col items-center gap-10 p-8 pt-8">
        <Logo />
        <Suspense fallback={<p className="text-cream/50">Even laden…</p>}>
          <Dashboard />
        </Suspense>
      </div>
    </main>
  );
}

async function Dashboard() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [games, friends] = await Promise.all([listGamesFor(user.id), friendsOverview(user.id)]);
  const running = games.filter((g) => g.status === "playing");
  const finished = games.filter((g) => g.status === "ended").slice(0, 5);

  return (
    <div className="flex w-full max-w-3xl flex-col gap-8">
      <div className="flex items-center justify-between rounded-3xl bg-ink-800/80 px-6 py-4 shadow-xl shadow-black/30">
        <div className="flex items-center gap-4">
          <Avatar url={user.avatarUrl} name={user.displayName} size={48} />
          <div>
            <p className="font-display text-2xl">Hoi {user.displayName}!</p>
            <p className="text-sm text-cream/60">@{user.username}</p>
          </div>
        </div>
        <form action={signOut}>
          <button className="text-sm text-cream/50 underline-offset-4 hover:text-coral hover:underline">Uitloggen</button>
        </form>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <form action={createLobbyAction}>
          <button className="h-full w-full rounded-3xl bg-sun p-5 text-left text-ink-950 shadow-lg shadow-black/30 transition hover:-translate-y-0.5 hover:brightness-110">
            <span className="block font-display text-2xl font-semibold">Nieuwe lobby</span>
            <span className="text-sm opacity-70">Nodig vrienden uit met een link</span>
          </button>
        </form>
        <form action={goToLobbyAction} className="flex flex-col justify-between gap-3 rounded-3xl bg-ink-800/80 p-5">
          <span className="font-display text-xl">Meedoen met code</span>
          <div className="flex gap-2">
            <input
              name="code"
              required
              maxLength={6}
              placeholder="ABC123"
              autoComplete="off"
              className="w-full rounded-xl bg-ink-900 px-3 py-2 font-display uppercase tracking-widest outline-none ring-1 ring-white/10 focus:ring-sun"
            />
            <button className="rounded-xl bg-ink-700 px-3 font-display font-semibold hover:bg-ink-700/70">Ga</button>
          </div>
        </form>
        <Link href="/play/local" className="rounded-3xl bg-ink-800/80 p-5 transition hover:-translate-y-0.5 hover:bg-ink-800">
          <span className="block font-display text-xl">Oefenspel</span>
          <span className="text-sm text-cream/60">Samen op één scherm</span>
        </Link>
      </div>

      <FriendsStrip friends={friends.friends} incoming={friends.incoming.length} />

      {running.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-xl">Lopende spellen</h2>
          <GameList games={running} />
        </section>
      )}
      {finished.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-xl text-cream/70">Laatst gespeeld</h2>
          <GameList games={finished} />
        </section>
      )}
    </div>
  );
}

function GameList({ games }: { games: Awaited<ReturnType<typeof listGamesFor>> }) {
  return (
    <ul className="flex flex-col gap-2">
      {games.map((g) => (
        <li key={g.id}>
          <Link
            href={`/game/${g.id}`}
            className={`flex items-center justify-between rounded-2xl px-5 py-3 transition hover:bg-ink-700 ${g.myTurn ? "bg-sun/15 ring-1 ring-sun/60" : "bg-ink-800/70"}`}
          >
            <span className="flex flex-wrap gap-x-4">
              {g.players.map((p, i) => (
                <span key={i}>
                  {p.isWinner && "👑 "}
                  {p.name} <span className="font-display tabular-nums text-cream/70">{p.score}</span>
                </span>
              ))}
            </span>
            {g.myTurn && <span className="font-display text-sun">Jouw beurt!</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
