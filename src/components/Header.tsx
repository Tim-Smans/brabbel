import Link from "next/link";
import { Logo } from "@/components/Logo";

export function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex items-center justify-between px-6 pt-4">
      <Link href="/" aria-label="Terug naar start">
        <Logo size={26} />
      </Link>
      {children}
    </header>
  );
}

export function Avatar({ url, name, size = 36 }: { url: string | null; name: string; size?: number }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" width={size} height={size} className="rounded-full" />
  ) : (
    <span
      className="flex items-center justify-center rounded-full bg-ink-700 font-display"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
      aria-hidden
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
