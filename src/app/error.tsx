"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <p className="text-6xl">🫠</p>
      <div>
        <h1 className="font-display text-3xl">Oeps, er ging iets mis</h1>
        <p className="mt-2 text-cream/60">Geen zorgen: je spel is opgeslagen. Probeer het opnieuw.</p>
      </div>
      <div className="flex gap-3">
        <button onClick={() => retry()} className="rounded-2xl bg-sun px-6 py-3 font-display text-lg font-semibold text-ink-950 hover:brightness-110">
          Opnieuw proberen
        </button>
        <Link href="/" className="rounded-2xl bg-ink-700 px-6 py-3 font-display text-lg font-semibold hover:bg-ink-700/70">
          Naar start
        </Link>
      </div>
    </main>
  );
}
