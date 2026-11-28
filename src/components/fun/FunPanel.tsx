"use client";
import type { ReactNode } from "react";
import { newPointerHue, useFunSettings } from "./funSettings";

/** The "Gekkigheden" menu: cosmetics and silly features. Add new ones as another <FunItem>. */
export function FunPanel() {
  const [settings, update] = useFunSettings();
  const color = `hsl(${settings.pointerHue} 95% 58%)`;

  return (
    <div className="flex flex-col gap-3">
      <FunItem
        icon={
          <svg width="28" height="36" viewBox="0 0 24 32" aria-hidden>
            <path d="M1.5 1.5 L1.5 25 L7.5 19.5 L11.5 29 L16 27 L12 18 L20 18 Z" fill={color} stroke="rgb(0 0 0 / 0.5)" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
        }
        title="Pointer"
        description="Een gigantische pointer die iedereen ziet. Werkt tijdens een spel als je niet aan de beurt bent. Gebruik op eigen risico broskis"
        on={settings.pointer}
        onToggle={() => update({ pointer: !settings.pointer })}
      >
        <button
          onClick={() => update({ pointerHue: newPointerHue(settings.pointerHue) })}
          className="flex items-center gap-2 rounded-xl bg-ink-700 px-3 py-1.5 font-display text-sm hover:bg-ink-700/70"
        >
          <span className="h-4 w-4 rounded-full ring-2 ring-white/20" style={{ background: color }} />
          🎲 Andere kleur
        </button>
      </FunItem>
      <p className="px-1 text-sm text-cream/40">Binnenkort meer gekkigheid…</p>
    </div>
  );
}

function FunItem({
  icon,
  title,
  description,
  on,
  onToggle,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  on: boolean;
  onToggle: () => void;
  children?: ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-3 rounded-2xl p-4 ring-1 transition ${on ? "bg-sun/10 ring-sun/30" : "bg-ink-900/50 ring-white/5"}`}>
      <div className="flex items-center gap-4">
        <span className="flex w-10 justify-center">{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg">{title}</p>
          <p className="text-sm text-cream/60">{description}</p>
        </div>
        <button
          role="switch"
          aria-checked={on}
          aria-label={title}
          onClick={onToggle}
          className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-sun" : "bg-ink-700"}`}
        >
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-cream shadow transition-all ${on ? "left-6" : "left-1"}`} />
        </button>
      </div>
      {on && children && <div className="flex gap-2 pl-14">{children}</div>}
    </div>
  );
}
