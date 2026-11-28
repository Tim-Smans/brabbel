"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { friendsAction, inviteAction } from "@/app/social/actions";
import { Avatar } from "@/components/Avatar";
import type { PlayerInfo } from "@/lib/types";
import { OnlineDot, useLive } from "./liveStore";

/** Friends list with an invite button, shown in an open lobby. */
export function InviteFriends({ lobbyId, inLobby }: { lobbyId: string; inLobby: string[] }) {
  const { online, friendsVersion } = useLive();
  const [friends, setFriends] = useState<PlayerInfo[] | null>(null);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    friendsAction().then((r) => {
      if (!cancelled && r.ok) setFriends(r.value.friends);
    });
    return () => {
      cancelled = true;
    };
  }, [friendsVersion]);

  if (friends === null) return null;

  const candidates = friends
    .filter((f) => !inLobby.includes(f.id))
    .sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)));

  const invite = async (id: string) => {
    setInvited((s) => new Set(s).add(id));
    const result = await inviteAction(lobbyId, id);
    if (!result.ok) {
      setError(result.error);
      setInvited((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }
  };

  return (
    <div>
      <p className="mb-2 font-display text-lg">Vrienden uitnodigen</p>
      {friends.length === 0 ? (
        <p className="text-sm text-cream/50">
          Nog geen vrienden. <Link href="/friends" className="text-sun hover:underline">Voeg ze toe</Link> of deel de link.
        </p>
      ) : candidates.length === 0 ? (
        <p className="text-sm text-cream/50">Al je vrienden zitten hier al!</p>
      ) : (
        <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
          {candidates.map((f) => (
            <li key={f.id} className="flex items-center justify-between rounded-xl bg-ink-900/50 px-3 py-1.5">
              <span className="flex items-center gap-2">
                <Avatar url={f.avatarUrl} name={f.displayName} size={28} />
                <span className="text-sm">{f.displayName}</span>
                <OnlineDot userId={f.id} />
              </span>
              <button
                onClick={() => invite(f.id)}
                disabled={invited.has(f.id)}
                className="rounded-lg bg-ink-700 px-2.5 py-1 text-xs font-semibold transition hover:bg-sun hover:text-ink-950 disabled:bg-transparent disabled:text-mint"
              >
                {invited.has(f.id) ? "Uitgenodigd ✓" : "Nodig uit"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-2 text-xs text-coral">{error}</p>}
    </div>
  );
}
