"use client";
import { useCallback, useEffect, useState, useTransition } from "react";
import {
  acceptFriendAction,
  addFriendAction,
  dismissSuggestionAction,
  friendsAction,
  removeFriendAction,
  suggestionsAction,
} from "@/app/social/actions";
import { Avatar } from "@/components/Avatar";
import { OnlineDot, useLive } from "@/components/social/liveStore";
import type { FriendSuggestion, FriendsOverview, PlayerInfo } from "@/lib/types";

export function FriendsManager({ initial, myUsername, compact = false }: { initial: FriendsOverview; myUsername: string; compact?: boolean }) {
  const { online, friendsVersion } = useLive();
  const [data, setData] = useState(initial);
  const [username, setUsername] = useState("");
  const [message, setMessage] = useState<{ tone: "good" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const [suggestions, setSuggestions] = useState<FriendSuggestion[]>([]);

  const reload = useCallback(async () => {
    const [friends, suggested] = await Promise.all([friendsAction(), suggestionsAction()]);
    if (friends.ok) setData(friends.value);
    if (suggested.ok) setSuggestions(suggested.value);
  }, []);

  // On open, and whenever someone accepted, declined or sent a request: refetch.
  useEffect(() => {
    let cancelled = false;
    Promise.all([friendsVersion > 0 ? friendsAction() : null, suggestionsAction()]).then(([friends, suggested]) => {
      if (cancelled) return;
      if (friends?.ok) setData(friends.value);
      if (suggested.ok) setSuggestions(suggested.value);
    });
    return () => {
      cancelled = true;
    };
  }, [friendsVersion]);

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, success?: string) =>
    startTransition(async () => {
      const result = await fn();
      setMessage(result.ok ? (success ? { tone: "good", text: success } : null) : { tone: "error", text: result.error ?? "Er ging iets mis." });
      await reload();
    });

  const friends = [...data.friends].sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)));

  return (
    <div className={`flex w-full flex-col gap-6 ${compact ? "" : "max-w-2xl"}`}>
      <div className={compact ? "" : "rounded-3xl bg-ink-800/80 p-6 shadow-xl ring-1 ring-white/5"}>
        {!compact && <h1 className="font-display text-3xl">Vrienden</h1>}
        <p className="mt-1 text-sm text-cream/60">
          Jouw gebruikersnaam is <b className="text-sun">@{myUsername}</b>. Geef die aan je vrienden, of voeg hen toe:
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const name = username;
            setUsername("");
            act(() => addFriendAction(name), "Verzoek verstuurd!");
          }}
          className="mt-4 flex gap-2"
        >
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="gebruikersnaam"
            required
            className="flex-1 rounded-xl bg-ink-900 px-3 py-2 outline-none ring-1 ring-white/10 focus:ring-sun"
          />
          <button disabled={pending} className="rounded-xl bg-sun px-4 font-display font-semibold text-ink-950 hover:brightness-110 disabled:opacity-50">
            Toevoegen
          </button>
        </form>
        {message && <p className={`mt-3 text-sm ${message.tone === "good" ? "text-mint" : "text-coral"}`}>{message.text}</p>}
      </div>

      {suggestions.length > 0 && (
        <Section title="Ken je deze mensen?">
          {suggestions.map((p) => (
            <Row key={p.id} person={p} note={`Uit je Discord-server ${p.servers.slice(0, 2).join(", ")}${p.servers.length > 2 ? " …" : ""}`}>
              <button
                onClick={() => act(() => addFriendAction(p.username), "Verzoek verstuurd!")}
                className="rounded-lg bg-sun px-3 py-1 text-sm font-semibold text-ink-950 hover:brightness-110"
              >
                Toevoegen
              </button>
              <button onClick={() => act(() => dismissSuggestionAction(p.id))} className="px-1 text-cream/40 hover:text-coral" title="Niet tonen">
                ✕
              </button>
            </Row>
          ))}
        </Section>
      )}

      {data.incoming.length > 0 && (
        <Section title="Verzoeken voor jou">
          {data.incoming.map((p) => (
            <Row key={p.id} person={p}>
              <button onClick={() => act(() => acceptFriendAction(p.id))} className="rounded-lg bg-mint/80 px-3 py-1 text-sm font-semibold text-ink-950">
                Accepteren
              </button>
              <button onClick={() => act(() => removeFriendAction(p.id))} className="rounded-lg bg-ink-700 px-3 py-1 text-sm">
                Weigeren
              </button>
            </Row>
          ))}
        </Section>
      )}

      <Section title={`Je vrienden (${friends.length})`}>
        {friends.length === 0 && <p className="text-sm text-cream/50">Nog niemand. Voeg je vrienden toe met hun gebruikersnaam.</p>}
        {friends.map((p) => (
          <Row key={p.id} person={p} showOnline>
            <button
              onClick={() => confirm(`${p.displayName} verwijderen als vriend?`) && act(() => removeFriendAction(p.id))}
              className="text-xs text-cream/40 hover:text-coral"
            >
              Verwijderen
            </button>
          </Row>
        ))}
      </Section>

      {data.outgoing.length > 0 && (
        <Section title="Wacht op antwoord">
          {data.outgoing.map((p) => (
            <Row key={p.id} person={p}>
              <button onClick={() => act(() => removeFriendAction(p.id))} className="text-xs text-cream/40 hover:text-coral">
                Intrekken
              </button>
            </Row>
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 font-display text-xl">{title}</h2>
      <ul className="flex flex-col gap-2">{children}</ul>
    </section>
  );
}

function Row({ person, showOnline, note, children }: { person: PlayerInfo; showOnline?: boolean; note?: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center justify-between rounded-2xl bg-ink-800/70 px-4 py-2">
      <span className="flex items-center gap-3">
        <Avatar url={person.avatarUrl} name={person.displayName} />
        <span>
          <span className="flex items-center gap-2 font-display">
            {person.displayName}
            {showOnline && <OnlineDot userId={person.id} />}
          </span>
          <span className="text-xs text-cream/50">{note ?? `@${person.username}`}</span>
        </span>
      </span>
      <span className="flex items-center gap-2">{children}</span>
    </li>
  );
}
