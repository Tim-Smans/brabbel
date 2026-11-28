"use client";
import { useSyncExternalStore } from "react";

/**
 * Tiny synthesized sound effects (Web Audio), no audio files needed.
 * Muting is remembered in localStorage.
 */

const KEY = "brabbel:muted";
let ctx: AudioContext | null = null;
let muted = typeof window !== "undefined" && window.localStorage.getItem(KEY) === "1";
const listeners = new Set<() => void>();

function audio(): AudioContext | null {
  if (typeof window === "undefined" || muted) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, at: number, duration: number, type: OscillatorType = "sine", volume = 0.12, slideTo?: number) {
  const a = audio();
  if (!a) return;
  const start = a.currentTime + at;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(a.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export const sfx = {
  /** A tile is put down. */
  place: () => tone(520, 0, 0.07, "triangle", 0.08, 380),
  /** A word was played. */
  play: () => {
    tone(440, 0, 0.12, "triangle", 0.1);
    tone(660, 0.07, 0.16, "triangle", 0.09);
  },
  /** It's your turn. */
  yourTurn: () => {
    tone(784, 0, 0.18, "sine", 0.1);
    tone(1046, 0.14, 0.3, "sine", 0.09);
  },
  /** Seven tiles at once! */
  bingo: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.09, 0.35, "triangle", 0.09)),
  /** A chat message came in. */
  chat: () => tone(880, 0, 0.09, "sine", 0.06),
  /** Word not accepted. */
  reject: () => tone(180, 0, 0.25, "sawtooth", 0.06, 120),
};

export function setMuted(value: boolean) {
  muted = value;
  window.localStorage.setItem(KEY, value ? "1" : "0");
  for (const l of listeners) l();
}

export function useMuted(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => muted,
    () => false,
  );
}
