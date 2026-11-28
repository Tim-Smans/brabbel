"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useFunSettings } from "./funSettings";

/**
 * The "Pointer" gag: players who are not on turn can show a giant cursor that
 * everyone sees. Positions are sent relative to the board (in board widths),
 * so the pointer lands on the same cell on every screen size.
 */

interface RemotePointer {
  x: number;
  y: number;
  hue: number;
  at: number;
}

const SEND_EVERY_MS = 90;
const HEARTBEAT_MS = 2000;
const STALE_MS = 6000;

/** Incoming pointers, kept outside React state so 10 updates/s don't re-render the game. */
export function createPointerStore() {
  let pointers: Record<string, RemotePointer> = {};
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    get: () => pointers,
    receive(payload: Record<string, unknown>) {
      const { playerId, x, y, hue } = payload;
      if (typeof playerId !== "string" || typeof x !== "number" || typeof y !== "number" || typeof hue !== "number") return;
      if (![x, y, hue].every(Number.isFinite)) return;
      pointers = {
        ...pointers,
        [playerId]: { x: clamp(x, -1, 2), y: clamp(y, -1, 2), hue: Math.round(Math.abs(hue)) % 360, at: Date.now() },
      };
      emit();
    },
    remove(playerId: unknown) {
      if (typeof playerId !== "string" || !(playerId in pointers)) return;
      pointers = { ...pointers };
      delete pointers[playerId];
      emit();
    },
    prune() {
      const now = Date.now();
      const fresh = Object.entries(pointers).filter(([, p]) => now - p.at < STALE_MS);
      if (fresh.length === Object.keys(pointers).length) return;
      pointers = Object.fromEntries(fresh);
      emit();
    },
  };
}
export type PointerStore = ReturnType<typeof createPointerStore>;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const boardRect = () => document.querySelector<HTMLElement>("[data-board]")?.getBoundingClientRect() ?? null;

interface Props {
  store: PointerStore;
  me: string;
  names: Record<string, string>;
  /** The player on turn: their pointer is never shown. */
  currentPlayerId: string | undefined;
  /** May I point right now (I'm a player, not on turn, game running)? */
  canPoint: boolean;
  send: (event: string, payload: Record<string, unknown>) => void;
}

export function PointerLayer({ store, me, names, currentPlayerId, canPoint, send }: Props) {
  const [{ pointer, pointerHue }] = useFunSettings();
  const active = canPoint && pointer;
  const remote = useSyncExternalStore(store.subscribe, store.get, store.get);
  const [mine, setMine] = useState<{ x: number; y: number } | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const t = setInterval(store.prune, 1000);
    return () => clearInterval(t);
  }, [store]);

  // Remote pointers are anchored to the board: follow it when the page scrolls or resizes.
  const [, setLayoutTick] = useState(0);
  useEffect(() => {
    const bump = () => setLayoutTick((n) => n + 1);
    window.addEventListener("scroll", bump, { passive: true });
    window.addEventListener("resize", bump);
    return () => {
      window.removeEventListener("scroll", bump);
      window.removeEventListener("resize", bump);
    };
  }, []);

  // Broadcast my cursor while active.
  useEffect(() => {
    if (!active) return;
    let lastSent = 0;
    let trailing: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      if (!last.current) return;
      lastSent = Date.now();
      send("pointer", { playerId: me, ...last.current, hue: pointerHue });
    };
    const onMove = (e: PointerEvent) => {
      setMine({ x: e.clientX, y: e.clientY });
      const rect = boardRect();
      if (!rect) return;
      last.current = { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.width };
      clearTimeout(trailing);
      const wait = SEND_EVERY_MS - (Date.now() - lastSent);
      if (wait <= 0) flush();
      else trailing = setTimeout(flush, wait);
    };
    const onLeave = () => {
      last.current = null;
      setMine(null);
      send("pointer-off", { playerId: me });
    };
    const heartbeat = setInterval(() => Date.now() - lastSent > HEARTBEAT_MS && flush(), HEARTBEAT_MS);
    window.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      clearTimeout(trailing);
      clearInterval(heartbeat);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      last.current = null;
      setMine(null);
      send("pointer-off", { playerId: me });
    };
  }, [active, me, pointerHue, send]);

  const rect = typeof document === "undefined" ? null : boardRect();
  const others = Object.entries(remote).filter(([id]) => id !== me && id !== currentPlayerId);

  return (
    <div className="pointer-events-none fixed inset-0 z-60 overflow-hidden" aria-hidden>
      {rect &&
        others.map(([id, p]) => (
          <BigPointer
            key={id}
            left={rect.left + p.x * rect.width}
            top={rect.top + p.y * rect.width}
            hue={p.hue}
            name={names[id] ?? "?"}
            smooth
          />
        ))}
      {active && mine && <BigPointer left={mine.x} top={mine.y} hue={pointerHue} name="Jij" />}
    </div>
  );
}

function BigPointer({ left, top, hue, name, smooth }: { left: number; top: number; hue: number; name: string; smooth?: boolean }) {
  const fill = `hsl(${hue} 95% 58%)`;
  const dark = `hsl(${hue} 80% 22%)`;
  return (
    <div
      className="absolute left-0 top-0 flex flex-col items-start"
      style={{
        transform: `translate(${left}px, ${top}px)`,
        transition: smooth ? `transform ${SEND_EVERY_MS + 30}ms linear` : undefined,
        filter: "drop-shadow(0 6px 10px rgb(0 0 0 / 0.45))",
      }}
    >
      {/* The tip of the arrow sits exactly on the coordinate. */}
      <svg width="72" height="96" viewBox="0 0 24 32" className="animate-[pointer-wiggle_1.4s_ease-in-out_infinite] origin-top-left">
        <path
          d="M1.5 1.5 L1.5 25 L7.5 19.5 L11.5 29 L16 27 L12 18 L20 18 Z"
          fill={fill}
          stroke={dark}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
      <div className="-mt-2 flex flex-col items-center" style={{ marginLeft: -6 }}>
        <svg width="84" height="56" viewBox="0 0 24 16" className="animate-[pointer-bounce_0.7s_ease-in-out_infinite]">
          <path d="M3 13 L12 4 L21 13" fill="none" stroke={dark} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M3 13 L12 4 L21 13" fill="none" stroke={fill} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span
          className="mt-0.5 whitespace-nowrap rounded-full px-2.5 py-0.5 font-display text-sm font-bold"
          style={{ background: fill, color: dark }}
        >
          {name}
        </span>
      </div>
    </div>
  );
}
