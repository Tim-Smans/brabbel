import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/auth";
import { loadGame } from "@/lib/games";
import { OnlineGame } from "./OnlineGame";

export default function GamePage({ params }: PageProps<"/game/[id]">) {
  return (
    <main className="flex flex-1 flex-col">
      <Header mode="locked" />
      <Suspense fallback={<p className="p-8 text-center text-cream/50">Spel laden…</p>}>
        <Game params={params} />
      </Suspense>
    </main>
  );
}

async function Game({ params }: { params: PageProps<"/game/[id]">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/game/${id}`);
  const game = await loadGame(id, user.id);
  if (!game) notFound();
  return <OnlineGame initial={game} me={user.id} />;
}
