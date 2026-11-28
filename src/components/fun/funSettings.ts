"use client";
import { useSyncExternalStore } from "react";

/**
 * "Gekkigheden": cosmetics and silly features, toggled in the in-game menu.
 * Stored per device in localStorage; shared between the header menu and the
 * game through a tiny external store.
 */
export interface FunSettings {
  /** Show a giant pointer to everyone while it is not your turn. */
  pointer: boolean;
  /** Hue (0-359) of your pointer. */
  pointerHue: number;
}

const KEY = "brabbel:fun";
const listeners = new Set<() => void>();
const randomHue = () => Math.floor(Math.random() * 360);
const DEFAULTS: FunSettings = { pointer: false, pointerHue: 0 };

let cachedRaw: string | null | undefined;
let cached: FunSettings = DEFAULTS;

function read(): FunSettings {
  const raw = window.localStorage.getItem(KEY);
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  let parsed: Partial<FunSettings> = {};
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch {}
  cached = {
    pointer: parsed.pointer === true,
    pointerHue: Number.isInteger(parsed.pointerHue) ? parsed.pointerHue! % 360 : randomHue(),
  };
  if (!raw) {
    // Keep the random colour stable; no need to notify, nobody has read it yet.
    cachedRaw = JSON.stringify(cached);
    window.localStorage.setItem(KEY, cachedRaw);
  }
  return cached;
}

function write(next: FunSettings) {
  window.localStorage.setItem(KEY, JSON.stringify(next));
  for (const l of listeners) l();
}

export function useFunSettings(): [FunSettings, (patch: Partial<FunSettings>) => void] {
  const settings = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => DEFAULTS,
  );
  return [settings, (patch) => write({ ...read(), ...patch })];
}

export const newPointerHue = (current: number) => (current + 60 + Math.floor(Math.random() * 240)) % 360;
