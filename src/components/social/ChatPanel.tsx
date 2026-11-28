"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { listChatAction, sendChatAction } from "@/app/social/actions";
import type { ChatMessage } from "@/lib/types";

const QUICK = ["👏", "😂", "😱", "🤔", "🔥", "GG"];
const COLORS = ["text-sun", "text-mint", "text-sky", "text-coral"];

interface Props {
  lobbyId: string;
  me: string;
  names: Record<string, string>;
  /** Player order, used to give everyone a stable colour. */
  order: string[];
  /** Bumped by the parent when the server pings "chat" on the lobby channel. */
  ping: number;
  className?: string;
  /** Called with messages from others that arrive after the first load. */
  onIncoming?: (messages: ChatMessage[]) => void;
  /** Bump to scroll to the newest message (e.g. when the panel is shown again). */
  scrollKey?: unknown;
}

export function ChatPanel({ lobbyId, me, names, order, ping, className = "", onIncoming, scrollKey }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const lastId = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const loadedOnce = useRef(false);
  const onIncomingRef = useRef(onIncoming);
  useEffect(() => {
    onIncomingRef.current = onIncoming;
  });

  const load = useCallback(async () => {
    const result = await listChatAction(lobbyId, lastId.current);
    if (!result.ok) return;
    const first = !loadedOnce.current;
    loadedOnce.current = true;
    if (result.value.length === 0) return;
    if (!first) {
      const fresh = result.value.filter((m) => m.id > lastId.current && m.userId !== me);
      if (fresh.length) onIncomingRef.current?.(fresh);
    }
    lastId.current = result.value.at(-1)!.id;
    setMessages((m) => [...m, ...result.value.filter((x) => !m.some((y) => y.id === x.id))].slice(-200));
  }, [lobbyId, me]);

  useEffect(() => {
    void load();
  }, [load, ping]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, scrollKey]);

  const send = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setText("");
    const result = await sendChatAction(lobbyId, trimmed);
    if (!result.ok) {
      setError(result.error);
      setText(trimmed);
      return;
    }
    setError(null);
    await load();
  };

  const color = (userId: string) => COLORS[Math.max(0, order.indexOf(userId)) % COLORS.length];

  return (
    <div className={`flex flex-col rounded-3xl bg-ink-800/70 ring-1 ring-white/5 ${className}`}>
      <div ref={listRef} className="flex min-h-24 flex-1 flex-col gap-1.5 overflow-y-auto p-4 text-sm">
        {messages.length === 0 && <p className="text-cream/40">Nog stil hier. Zeg eens hoi!</p>}
        {messages.map((m) => {
          const short = [...m.text].length <= 3 && QUICK.includes(m.text);
          return (
            <p key={m.id} className={m.userId === me ? "text-right" : ""}>
              {m.userId !== me && <span className={`mr-1.5 font-display font-semibold ${color(m.userId)}`}>{names[m.userId] ?? "?"}</span>}
              <span className={short ? "text-2xl" : "text-cream/90"}>{m.text}</span>
            </p>
          );
        })}
      </div>
      {error && <p className="px-4 pb-1 text-xs text-coral">{error}</p>}
      <div className="flex gap-1 px-3">
        {QUICK.map((q) => (
          <button key={q} onClick={() => send(q)} className="rounded-lg px-1.5 py-0.5 text-base transition hover:bg-ink-700" title={`Stuur ${q}`}>
            {q}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
        className="flex gap-2 p-3"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder="Typ een bericht…"
          className="min-w-0 flex-1 rounded-xl bg-ink-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-sun"
        />
        <button className="rounded-xl bg-ink-700 px-3 font-display text-sm font-semibold hover:bg-ink-700/70">Stuur</button>
      </form>
    </div>
  );
}
