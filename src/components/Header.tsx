import Link from "next/link";
import { Logo } from "@/components/Logo";
import { InGameMenu } from "@/components/menu/InGameMenu";
import { SoundSettings } from "@/components/game/SoundSettings";

const NAV = [
  { href: "/", label: "Spelen" },
  { href: "/friends", label: "Vrienden" },
  { href: "/leaderboard", label: "Ranglijst" },
  { href: "/brabbelboek", label: "Brabbelboek" },
  { href: "/me", label: "Profiel" },
];

/**
 * - "nav": normal page navigation.
 * - "locked": lobby and game pages. Players must not wander off, so the logo
 *   is not a link and the menu only opens dialogs on top of the page.
 */
export function Header({ mode = "nav", hideLogo = false }: { mode?: "nav" | "locked"; hideLogo?: boolean }) {
  return (
    <header className="flex items-center justify-between px-6 pt-4">
      {hideLogo ? (
        <span />
      ) : mode === "locked" ? (
        <Logo size={26} />
      ) : (
        <Link href="/" aria-label="Terug naar start">
          <Logo size={26} />
        </Link>
      )}
      <div className="flex items-center gap-2">
        {mode === "locked" ? (
          <InGameMenu />
        ) : (
          <nav className="flex items-center gap-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-xl px-3 py-1.5 font-display text-sm text-cream/70 transition hover:bg-ink-800 hover:text-cream">
                {n.label}
              </Link>
            ))}
          </nav>
        )}
        {/* Always in the top-right corner: sound and music volume. */}
        <SoundSettings />
      </div>
    </header>
  );
}

export { Avatar } from "@/components/Avatar";
