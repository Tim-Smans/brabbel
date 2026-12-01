"use client";
import { useEffect, useState } from "react";
import { setVolume, sfx, useVolumes, type Volumes } from "./sound";

/** Gear button that opens a centred dialog with volume sliders for sound effects and music. */
export function SoundSettings() {
  const [open, setOpen] = useState(false);
  const volumes = useVolumes();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`rounded-lg px-2 py-1 text-lg transition hover:rotate-45 ${open ? "text-cream" : "text-cream/50 hover:text-cream"}`}
        title="Geluidsinstellingen"
        aria-label="Geluidsinstellingen"
        aria-expanded={open}
      >
        ⚙️
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/70 p-6 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-label="Geluid"
            className="flex w-full max-w-sm flex-col gap-5 rounded-3xl bg-ink-800 p-6 shadow-2xl ring-1 ring-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl">Geluid</h2>
              <button onClick={() => setOpen(false)} className="rounded-lg px-2 text-xl text-cream/60 hover:text-coral" aria-label="Sluiten">
                ✕
              </button>
            </div>
            <Slider label="🔔 Geluidseffecten" kind="sfx" volumes={volumes} onRelease={() => sfx.play()} />
            <Slider label="🎵 Muziek" kind="music" volumes={volumes} />
          </div>
        </div>
      )}
    </>
  );
}

function Slider({ label, kind, volumes, onRelease }: { label: string; kind: keyof Volumes; volumes: Volumes; onRelease?: () => void }) {
  const percent = Math.round(volumes[kind] * 100);
  return (
    <label className="flex flex-col gap-1">
      <span className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-cream/60">{percent === 0 ? "uit" : `${percent}%`}</span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        onChange={(e) => setVolume(kind, Number(e.target.value) / 100)}
        // A sample at the new volume, once the player lets go.
        onPointerUp={onRelease}
        onKeyUp={onRelease}
        className="w-full accent-[var(--sun)]"
      />
    </label>
  );
}
