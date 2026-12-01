"use client";
import { useSyncExternalStore } from "react";

/**
 * Tiny synthesized sound effects (Web Audio) plus the background song.
 * Both volumes are remembered in localStorage.
 */

export interface Volumes {
  /** 0..1 */
  sfx: number;
  /** 0..1 */
  music: number;
}

const KEY = "brabbel:volume";
const OLD_MUTED_KEY = "brabbel:muted";
const DEFAULT_VOLUMES: Volumes = { sfx: 1, music: 0.4 };
const SONG_URL = "/brabbel_song.mp3";

function loadVolumes(): Volumes {
  if (typeof window === "undefined") return DEFAULT_VOLUMES;
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Volumes> | null;
    if (saved) return { ...DEFAULT_VOLUMES, ...saved };
  } catch {
    // corrupt value: fall back to the defaults
  }
  // Someone who muted the old way keeps silent effects.
  return window.localStorage.getItem(OLD_MUTED_KEY) === "1" ? { ...DEFAULT_VOLUMES, sfx: 0 } : DEFAULT_VOLUMES;
}

let ctx: AudioContext | null = null;
let volumes = loadVolumes();
const listeners = new Set<() => void>();

function audio(): AudioContext | null {
  if (typeof window === "undefined" || volumes.sfx <= 0) return null;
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
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * volumes.sfx), start + 0.01);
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

export function setVolume(kind: keyof Volumes, value: number) {
  volumes = { ...volumes, [kind]: Math.min(1, Math.max(0, value)) };
  window.localStorage.setItem(KEY, JSON.stringify(volumes));
  if (song) song.volume = volumes.music;
  if (kind === "music" && musicOn && volumes.music > 0) void song?.play().catch(() => {});
  for (const l of listeners) l();
}

export function useVolumes(): Volumes {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => volumes,
    () => DEFAULT_VOLUMES,
  );
}

let song: HTMLAudioElement | null = null;
/** A game is on screen and wants music. */
let musicOn = false;

/**
 * Play the song on repeat while a game is on screen. Browsers only allow sound
 * after the player interacted with the page, so if the first attempt is
 * blocked, it starts on the next click or key press. Returns a stop function.
 */
export function startMusic(): () => void {
  song ??= Object.assign(new Audio(SONG_URL), { loop: true, preload: "auto" });
  const audioEl = song;
  audioEl.volume = volumes.music;
  musicOn = true;

  const tryPlay = () => {
    if (volumes.music > 0 && audioEl.paused) void audioEl.play().catch(() => {});
  };
  const onInteract = () => {
    tryPlay();
    if (!audioEl.paused) removeListeners();
  };
  const removeListeners = () => {
    window.removeEventListener("pointerdown", onInteract);
    window.removeEventListener("keydown", onInteract);
  };
  window.addEventListener("pointerdown", onInteract);
  window.addEventListener("keydown", onInteract);
  tryPlay();

  return () => {
    musicOn = false;
    removeListeners();
    audioEl.pause();
  };
}
