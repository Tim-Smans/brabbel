"use client";
import { useEffect, useState, type ReactNode } from "react";
import { brabbelboekAction, leaderboardAction, myStatsAction, myUsernameAction } from "@/app/menu/actions";
import { friendsAction } from "@/app/social/actions";
import { FriendsManager } from "@/app/friends/FriendsManager";
import { Avatar } from "@/components/Avatar";
import type { FriendsOverview } from "@/lib/types";
import { FunPanel } from "@/components/fun/FunPanel";

type Panel = "leaderboard" | "brabbelboek" | "friends" | "stats" | "fun";

const ITEMS: { id: Panel; label: string }[] = [
  { id: "fun", label: "🎉 Gekkigheid" },
  { id: "friends", label: "Vrienden" },
  { id: "leaderboard", label: "Ranglijst" },
  { id: "brabbelboek", label: "Brabbelboek" },
  { id: "stats", label: "Mijn stats" },
];

/**
 * Navigation for lobby and game pages: everything opens in a dialog on top of
 * the page, so you never leave the lobby or the game (and realtime keeps going).
 */
export function InGameMenu() {
  const [open, setOpen] = useState<Panel | null>(null);
  return (
    <>
      <nav className="flex items-center gap-1">
        {ITEMS.map((item) => (
          <button
            key={item.id}
            onClick={() => setOpen(item.id)}
            className="rounded-xl px-3 py-1.5 font-display text-sm text-cream/70 transition hover:bg-ink-800 hover:text-cream"
          >
            {item.label}
          </button>
        ))}
      </nav>
      {open && (
        <Dialog title={ITEMS.find((i) => i.id === open)!.label} onClose={() => setOpen(null)}>
          {open === "leaderboard" && <LeaderboardPanel />}
          {open === "brabbelboek" && <BrabbelboekPanel />}
          {open === "friends" && <FriendsPanel />}
          {open === "stats" && <StatsPanel />}
          {open === "fun" && <FunPanel />}
        </Dialog>
      )}
    </>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/70 p-6 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-3xl bg-ink-800 shadow-2xl ring-1 ring-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 className="font-display text-2xl">{title}</h2>
          <button onClick={onClose} className="rounded-lg px-2 text-xl text-cream/60 hover:text-coral" aria-label="Sluiten">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto px-6 pb-6">{children}</div>
      </div>
    </div>
  );
}

/** Load once when the panel opens. */
function useLoad<T>(load: () => Promise<T>): T | undefined {
  const [data, setData] = useState<T>();
  useEffect(() => {
    let cancelled = false;
    load().then((d) => !cancelled && setData(d));
    return () => {
      cancelled = true;
    };
  }, [load]);
  return data;
}

const Loading = () => <p className="text-cream/50">Laden…</p>;

function LeaderboardPanel() {
  const rows = useLoad(leaderboardAction);
  if (rows === undefined) return <Loading />;
  if (!rows?.length) return <p className="text-cream/60">Nog geen uitgespeelde online spellen.</p>;
  const medals = ["🥇", "🥈", "🥉"];
  return (
    <ol className="flex flex-col gap-2">
      {rows.map((r, i) => (
        <li key={r.player.id} className={`flex items-center justify-between rounded-2xl px-4 py-2 ${i === 0 ? "bg-sun/15" : "bg-ink-900/50"}`}>
          <span className="flex items-center gap-3">
            <span className="w-7 text-center font-display text-cream/60">{medals[i] ?? i + 1}</span>
            <Avatar url={r.player.avatarUrl} name={r.player.displayName} size={30} />
            <span>
              <span className="block font-display">{r.player.displayName}</span>
              <span className="text-xs text-cream/50">
                {r.games} gespeeld · {r.wins} gewonnen
              </span>
            </span>
          </span>
          <span className="font-display text-2xl tabular-nums text-sun">{r.rating}</span>
        </li>
      ))}
    </ol>
  );
}

function BrabbelboekPanel() {
  const words = useLoad(brabbelboekAction);
  if (words === undefined) return <Loading />;
  if (!words?.length) return <p className="text-cream/60">Nog leeg. Betwist een afgewezen woord en overtuig je vrienden!</p>;
  return (
    <ul className="flex flex-col gap-2">
      {words.map((w) => (
        <li key={w.key} className="flex items-center justify-between rounded-2xl bg-ink-900/50 px-4 py-2">
          <span className="font-display text-xl tracking-wide text-coral">{w.display}</span>
          <span className="text-sm text-cream/60">{w.by?.displayName ?? "Onbekend"}</span>
        </li>
      ))}
    </ul>
  );
}

const loadFriends = async () => {
  const [friends, username] = await Promise.all([friendsAction(), myUsernameAction()]);
  return friends.ok && username ? { friends: friends.value as FriendsOverview, username } : null;
};

function FriendsPanel() {
  const data = useLoad(loadFriends);
  if (data === undefined) return <Loading />;
  if (!data) return <p className="text-coral">Kon je vrienden niet laden.</p>;
  return <FriendsManager initial={data.friends} myUsername={data.username} compact />;
}

function StatsPanel() {
  const stats = useLoad(myStatsAction);
  if (stats === undefined) return <Loading />;
  if (!stats) return <p className="text-coral">Kon je stats niet laden.</p>;
  const winRate = stats.games ? Math.round((stats.wins / stats.games) * 100) : 0;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-4 gap-2">
        <Mini label="Rating" value={stats.rating ?? "—"} highlight />
        <Mini label="Gespeeld" value={stats.games} />
        <Mini label="Gewonnen" value={`${stats.wins} (${winRate}%)`} />
        <Mini label="Gem. score" value={stats.avgScore} />
        <Mini label="Beste zet" value={stats.bestMove?.score ?? 0} />
        <Mini label="Hoogste score" value={stats.highScore} />
        <Mini label="Bingo's" value={stats.bingos} />
        <Mini label="Langste woord" value={stats.longestWord ?? "—"} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {stats.achievements.map((a) => (
          <div key={a.id} title={a.description} className={`flex items-center gap-2 rounded-xl p-2 text-sm ${a.unlocked ? "bg-sun/10" : "opacity-40 grayscale"}`}>
            <span className="text-2xl">{a.icon}</span>
            {a.title}
          </div>
        ))}
      </div>
    </div>
  );
}

function Mini({ label, value, highlight }: { label: string; value: string | number; highlight?: boolean }) {
  return (
    <div className="rounded-xl bg-ink-900/50 p-3">
      <p className="text-xs text-cream/50">{label}</p>
      <p className={`truncate font-display text-xl tabular-nums ${highlight ? "text-sun" : ""}`}>{value}</p>
    </div>
  );
}
