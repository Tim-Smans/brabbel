import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/auth";
import { getLobbyView, joinLobby, LobbyError } from "@/lib/lobbies";
import { MAX_LOBBY_PLAYERS } from "@/lib/types";
import { LobbyRoom } from "./LobbyRoom";

export default function LobbyPage({ params }: PageProps<"/lobby/[code]">) {
  return (
    <main className="flex flex-1 flex-col">
      <Header mode="locked" />
      <Suspense fallback={<p className="p-8 text-center text-cream/50">Lobby laden…</p>}>
        <Lobby params={params} />
      </Suspense>
    </main>
  );
}

async function Lobby({ params }: { params: PageProps<"/lobby/[code]">["params"] }) {
  const { code } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/lobby/${code}`);
  let lobby = await getLobbyView(code);
  if (!lobby) notFound();

  // Opening an invite link means you want to play: join on the server before
  // rendering, so it never depends on client effects.
  const member = lobby.players.some((p) => p.id === user.id);
  if (!member && lobby.status === "open" && lobby.players.length + lobby.bots.length < MAX_LOBBY_PLAYERS) {
    try {
      await joinLobby(code, user.id);
      lobby = (await getLobbyView(code)) ?? lobby;
    } catch (e) {
      if (!(e instanceof LobbyError)) throw e;
    }
  }

  if (lobby.gameId && lobby.players.some((p) => p.id === user.id)) redirect(`/game/${lobby.gameId}`);
  return <LobbyRoom initial={lobby} me={user.id} />;
}
