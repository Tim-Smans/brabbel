"use client";
import { unstable_rethrow, useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { DEFAULT_FEATURES, type FeatureFlags, type Language } from "@/engine";
import { Avatar } from "@/components/Header";
import { GameOptions } from "@/components/game/GameOptions";
import { useRealtimePing } from "@/components/useRealtimePing";
import { MAX_LOBBY_PLAYERS, TURN_TIMER_OPTIONS, type LobbyView } from "@/lib/types";
import { getLobbyAction, joinLobbyAction, leaveLobbyAction, setReadyAction, startGameAction, updateSettingsAction } from "../actions";

const timerLabel = (s: number) => (s === 0 ? "Geen" : s < 60 ? `${s}s` : `${s / 60} min`);

export function LobbyRoom({ initial, me }: { initial: LobbyView; me: string }) {
  const router = useRouter();
  const [lobby, setLobby] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  const isMember = lobby.players.some((p) => p.id === me);
  const isHost = lobby.hostId === me;
  const self = lobby.players.find((p) => p.id === me);
  const others = lobby.players.filter((p) => p.id !== lobby.hostId);
  const canStart = isHost && lobby.players.length >= 2 && others.every((p) => p.ready);

  const refresh = useCallback(async () => {
    const result = await getLobbyAction(lobby.code);
    if (!result.ok) return;
    if (!result.value) return router.push("/");
    setLobby(result.value);
    if (result.value.gameId && result.value.players.some((p) => p.id === me)) router.push(`/game/${result.value.gameId}`);
  }, [lobby.code, me, router]);

  useRealtimePing(`lobby:${lobby.id}`, (payload) => {
    if (typeof payload.gameId === "string" && isMember) router.push(`/game/${payload.gameId}`);
    else refresh();
  });

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      try {
        const result = await fn();
        setError(result.ok ? null : (result.error ?? "Er ging iets mis."));
        if (result.ok) await refresh();
      } catch (e) {
        unstable_rethrow(e); // redirects from server actions are thrown on purpose
        console.error(e);
        setError("Geen verbinding met de server. Ververs de pagina en probeer het opnieuw.");
      }
    });

  const language = (lobby.settings.language ?? "nl") as Language;
  const features = { ...DEFAULT_FEATURES, ...lobby.settings.features } as FeatureFlags;
  const turnSeconds = lobby.settings.turnSeconds ?? 120;

  const changeSettings = (next: typeof lobby.settings) => {
    setLobby({ ...lobby, settings: next });
    act(() => updateSettingsAction(lobby.code, next));
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/lobby/${lobby.code}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-1 items-start justify-center gap-8 p-8">
      <section className="flex w-96 flex-col gap-5 rounded-3xl bg-ink-800/80 p-6 shadow-2xl ring-1 ring-white/5">
        <div>
          <p className="text-sm text-cream/60">Lobbycode</p>
          <p className="font-display text-5xl tracking-[0.2em] text-sun">{lobby.code}</p>
        </div>
        <button onClick={copyLink} className="rounded-2xl bg-ink-700 px-4 py-2 font-display font-semibold transition hover:bg-ink-700/70">
          {copied ? "Gekopieerd! ✓" : "Kopieer uitnodigingslink"}
        </button>

        <div>
          <p className="mb-2 font-display text-lg">
            Spelers <span className="text-cream/50">{lobby.players.length}/{MAX_LOBBY_PLAYERS}</span>
          </p>
          <ul className="flex flex-col gap-2">
            {lobby.players.map((p) => (
              <li key={p.id} className="flex items-center justify-between rounded-2xl bg-ink-900/60 px-3 py-2">
                <span className="flex items-center gap-3">
                  <Avatar url={p.avatarUrl} name={p.displayName} />
                  <span>
                    <span className="block font-display">
                      {p.displayName} {p.id === lobby.hostId && <span title="Host">👑</span>}
                    </span>
                    <span className="text-xs text-cream/50">@{p.username}</span>
                  </span>
                </span>
                {p.id !== lobby.hostId && (
                  <span className={`text-sm font-semibold ${p.ready ? "text-mint" : "text-cream/40"}`}>{p.ready ? "Klaar" : "Wacht…"}</span>
                )}
              </li>
            ))}
            {Array.from({ length: MAX_LOBBY_PLAYERS - lobby.players.length }, (_, i) => (
              <li key={`empty-${i}`} className="rounded-2xl border border-dashed border-white/10 px-3 py-3 text-sm text-cream/30">
                Vrije plek
              </li>
            ))}
          </ul>
        </div>

        {error && <p className="rounded-2xl bg-coral/15 px-4 py-3 text-sm text-coral">{error}</p>}

        {!isMember ? (
          lobby.players.length < MAX_LOBBY_PLAYERS && lobby.status === "open" ? (
            <BigButton disabled={pending} onClick={() => act(() => joinLobbyAction(lobby.code))}>
              Doe mee!
            </BigButton>
          ) : (
            <p className="text-center text-cream/60">Deze lobby is vol of al begonnen.</p>
          )
        ) : isHost ? (
          <BigButton disabled={!canStart || pending} onClick={() => act(() => startGameAction(lobby.code))}>
            {lobby.players.length < 2 ? "Wacht op vrienden…" : canStart ? "Start het spel!" : "Wacht tot iedereen klaar is"}
          </BigButton>
        ) : (
          <BigButton disabled={pending} tone={self?.ready ? "plain" : "primary"} onClick={() => act(() => setReadyAction(lobby.code, !self?.ready))}>
            {self?.ready ? "Toch niet klaar" : "Ik ben klaar!"}
          </BigButton>
        )}

        {isMember && (
          <button onClick={() => act(() => leaveLobbyAction(lobby.code))} className="text-sm text-cream/50 hover:text-coral">
            Lobby verlaten
          </button>
        )}
      </section>

      <section className="flex w-136 flex-col gap-5 rounded-3xl bg-ink-800/60 p-6 ring-1 ring-white/5">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-2xl">Spelregels</h2>
          {!isHost && <p className="text-xs text-cream/50">Alleen de host kan dit aanpassen</p>}
        </div>
        <fieldset disabled={!isHost} className="flex flex-col gap-5 disabled:opacity-70">
          <GameOptions
            value={{ language, features }}
            onChange={(v) => changeSettings({ ...lobby.settings, language: v.language, features: v.features })}
          />
          <div>
            <p className="mb-2 font-display text-lg">Tijd per beurt</p>
            <div className="flex gap-2">
              {TURN_TIMER_OPTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => changeSettings({ ...lobby.settings, turnSeconds: s })}
                  className={`flex-1 rounded-xl px-3 py-2 font-display font-semibold transition ${
                    turnSeconds === s ? "bg-sun text-ink-950" : "bg-ink-700 hover:bg-ink-700/70"
                  }`}
                >
                  {timerLabel(s)}
                </button>
              ))}
            </div>
          </div>
        </fieldset>
      </section>
    </div>
  );
}

function BigButton({
  children,
  onClick,
  disabled,
  tone = "primary",
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "primary" | "plain";
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-2xl py-3 font-display text-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
        tone === "primary" ? "bg-sun text-ink-950 hover:brightness-110" : "bg-ink-700 hover:bg-ink-700/70"
      }`}
    >
      {children}
    </button>
  );
}
