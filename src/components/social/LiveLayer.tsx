"use client";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { dismissInviteAction, invitesAction } from "@/app/social/actions";
import { Avatar } from "@/components/Avatar";
import { useRealtime } from "@/components/useRealtimePing";
import { createSupabaseBrowser } from "@/lib/supabase/client";
import type { InviteView } from "@/lib/types";
import { liveStore } from "./liveStore";

/**
 * Mounted once for logged-in users (root layout):
 * - announces "I'm online" via Supabase Presence and keeps the online list,
 * - listens on the personal channel for invites and friend changes,
 * - shows invites as toasts.
 */
export function LiveLayer({ me }: { me: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [invites, setInvites] = useState<InviteView[]>([]);

  useEffect(() => {
    const supabase = createSupabaseBrowser();
    const channel = supabase.channel("online", { config: { presence: { key: me } } });
    channel
      .on("presence", { event: "sync" }, () => liveStore.setOnline(Object.keys(channel.presenceState())))
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") await channel.track({ since: new Date().toISOString() });
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [me]);

  const loadInvites = useCallback(async () => {
    const result = await invitesAction();
    if (result.ok) setInvites(result.value);
  }, []);

  useEffect(() => {
    let cancelled = false;
    invitesAction().then((r) => {
      if (!cancelled && r.ok) setInvites(r.value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useRealtime(`user:${me}`, {
    invite: () => void loadInvites(),
    friends: () => liveStore.bumpFriends(),
    update: () => void loadInvites(),
  });

  const dismiss = (id: number) => {
    setInvites((list) => list.filter((i) => i.id !== id));
    void dismissInviteAction(id);
  };

  // Don't nag about the lobby you're already looking at.
  // In a lobby or a running game you're busy: invites wait until you're back.
  const busy = pathname.startsWith("/lobby/") || (pathname.startsWith("/game/") && !pathname.endsWith("/replay")) || pathname === "/play/local";
  const visible = busy ? [] : invites;
  if (visible.length === 0) return null;

  return (
    <div className="fixed right-6 bottom-6 z-50 flex w-80 flex-col gap-3">
      {visible.map((invite) => (
        <div key={invite.id} className="flex flex-col gap-3 rounded-3xl bg-ink-700 p-4 shadow-2xl shadow-black/50 ring-1 ring-sun/50">
          <div className="flex items-center gap-3">
            <Avatar url={invite.from.avatarUrl} name={invite.from.displayName} />
            <p>
              <b className="font-display">{invite.from.displayName}</b> nodigt je uit voor een potje Brabbel!
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                dismiss(invite.id);
                router.push(`/lobby/${invite.code}`);
              }}
              className="flex-1 rounded-xl bg-sun py-2 font-display font-semibold text-ink-950 hover:brightness-110"
            >
              Doe mee!
            </button>
            <button onClick={() => dismiss(invite.id)} className="rounded-xl bg-ink-800 px-3 py-2 text-sm hover:bg-ink-900">
              Later
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
