import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/auth";
import { loadGame } from "@/lib/games";
import { Replay } from "./Replay";

export default function ReplayPage({ params }: PageProps<"/game/[id]/replay">) {
  return (
    <main className="flex flex-1 flex-col">
      <Header />
      <Suspense fallback={<p className="p-8 text-center text-cream/50">Replay laden…</p>}>
        <ReplayLoader params={params} />
      </Suspense>
    </main>
  );
}

async function ReplayLoader({ params }: { params: PageProps<"/game/[id]/replay">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/game/${id}/replay`);
  const game = await loadGame(id, user.id);
  if (!game) notFound();
  // Only finished games: during play the move list would reveal nothing secret, but the game page is the place to watch.
  if (game.view.status !== "ended") redirect(`/game/${id}`);

  const names = Object.fromEntries(game.players.map((p) => [p.id, p.displayName]));
  return (
    <Replay
      layoutId={game.view.settings.layoutId}
      finalBoard={game.view.board}
      moves={game.view.moves}
      players={game.view.players.map((p) => ({ id: p.id, name: names[p.id] ?? "?", finalScore: p.score }))}
    />
  );
}
