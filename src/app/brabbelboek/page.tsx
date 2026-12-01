import Link from "next/link";
import { Suspense } from "react";
import { Avatar, Header } from "@/components/Header";
import { TileFace } from "@/components/game/Tile";
import { brabbelboekList } from "@/lib/stats";

export default function BrabbelboekPage() {
  return (
    <main className="flex flex-1 flex-col">
      <Header />
      <div className="flex flex-1 justify-center p-8">
        <div className="flex w-full max-w-3xl flex-col gap-6">
          <div>
            <h1 className="font-display text-4xl">📖 Het Brabbelboek</h1>
            <p className="text-sm text-cream/60">
              Woorden die niet in het woordenboek stonden, maar die de groep toch goedkeurde. Elke speler mag per spel één woord laten goedkeuren; na
              het spel kiezen de spelers samen welk van die woorden hier voorgoed in komt. Ze tellen in elk spel waar het Brabbelboek aanstaat.
            </p>
          </div>
          <Suspense fallback={<p className="text-cream/50">Laden…</p>}>
            <Words />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

const date = new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", year: "numeric" });

async function Words() {
  const words = await brabbelboekList();
  if (words.length === 0) {
    return <p className="text-cream/60">Nog leeg. Betwist een afgewezen woord in een spel en overtuig je vrienden!</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {words.map((w) => (
        <li key={w.key} className="flex items-center justify-between rounded-2xl bg-ink-800/70 px-5 py-3">
          <span className="flex gap-1" style={{ fontSize: 22 }}>
            {w.display
              .replaceAll("IJ", "Ĳ")
              .split("")
              .map((ch, i) => (
                <span key={i} className="h-9 w-9">
                  <TileFace letter={ch === "Ĳ" ? "IJ" : ch} points={0} isBlank />
                </span>
              ))}
          </span>
          <span className="flex items-center gap-3 text-right text-sm text-cream/60">
            <span>
              {w.by ? (
                <Link href={`/u/${w.by.username}`} className="text-cream hover:text-sun">
                  {w.by.displayName}
                </Link>
              ) : (
                "Onbekend"
              )}
              <span className="block text-xs">
                {date.format(new Date(w.createdAt))}
                {w.gameId && (
                  <>
                    {" · "}
                    <Link href={`/game/${w.gameId}/replay`} className="hover:text-sun">
                      bekijk spel
                    </Link>
                  </>
                )}
              </span>
            </span>
            {w.by && <Avatar url={w.by.avatarUrl} name={w.by.displayName} size={32} />}
          </span>
        </li>
      ))}
    </ul>
  );
}
