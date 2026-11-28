"use client";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import type { PlayerInfo } from "@/lib/types";
import { OnlineDot, useLive } from "./liveStore";

/** Home page: your friends, online ones first. */
export function FriendsStrip({ friends, incoming }: { friends: PlayerInfo[]; incoming: number }) {
  const { online } = useLive();
  const sorted = [...friends].sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)));
  const onlineCount = friends.filter((f) => online.has(f.id)).length;

  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-display text-xl">
          Vrienden {friends.length > 0 && <span className="text-sm text-cream/50">{onlineCount} online</span>}
        </h2>
        <Link href="/friends" className="text-sm text-sun hover:underline">
          {incoming > 0 ? `${incoming} nieuw${incoming === 1 ? "" : "e"} verzoek${incoming === 1 ? "" : "en"} →` : "Beheren →"}
        </Link>
      </div>
      {friends.length === 0 ? (
        <p className="text-sm text-cream/50">
          Nog geen vrienden. <Link href="/friends" className="text-sun hover:underline">Voeg ze toe</Link>.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {sorted.map((f) => (
            <li key={f.id} className={`flex items-center gap-2 rounded-full bg-ink-800/70 py-1 pr-3 pl-1 ${online.has(f.id) ? "" : "opacity-60"}`}>
              <Avatar url={f.avatarUrl} name={f.displayName} size={26} />
              <span className="text-sm">{f.displayName}</span>
              <OnlineDot userId={f.id} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
