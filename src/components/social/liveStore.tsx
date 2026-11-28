"use client";
import { useSyncExternalStore } from "react";

/**
 * Tiny global store fed by <LiveLayer>: who is online, and a counter that bumps
 * whenever friend data changes (so pages can refetch).
 */
interface LiveState {
  online: ReadonlySet<string>;
  friendsVersion: number;
}

let state: LiveState = { online: new Set(), friendsVersion: 0 };
const listeners = new Set<() => void>();

function emit(next: LiveState) {
  state = next;
  for (const l of listeners) l();
}

export const liveStore = {
  setOnline(ids: string[]) {
    emit({ ...state, online: new Set(ids) });
  },
  bumpFriends() {
    emit({ ...state, friendsVersion: state.friendsVersion + 1 });
  },
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const EMPTY: LiveState = { online: new Set(), friendsVersion: 0 };

export function useLive(): LiveState {
  return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}

export function OnlineDot({ userId, className = "" }: { userId: string; className?: string }) {
  const { online } = useLive();
  const on = online.has(userId);
  return (
    <span
      title={on ? "Online" : "Offline"}
      className={`inline-block h-2.5 w-2.5 rounded-full ${on ? "bg-mint shadow-[0_0_6px_var(--mint)]" : "bg-cream/20"} ${className}`}
    />
  );
}
