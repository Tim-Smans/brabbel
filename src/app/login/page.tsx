import { Suspense } from "react";
import { signInAsTester, signInWithDiscord } from "@/app/auth/actions"; // TEST-LOGIN: signInAsTester
import { TEST_LOGIN_ENABLED } from "@/lib/testLogin"; // TEST-LOGIN
import { Logo } from "@/components/Logo";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-10 p-8">
      <Logo size={64} />
      <p className="font-display text-xl text-cream/80">Want het Scrabble noemen is illegaal :)</p>
      <Suspense fallback={<LoginButton next="/" />}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
      <p className="max-w-sm text-center text-xs text-cream/40">
        Nederlandse woorden: OpenTaal (opentaal.org), BSD/CC BY 3.0. Engelse woorden: ENABLE, publiek domein.
      </p>
    </main>
  );
}

async function LoginForm({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/";
  const error = params.error === "auth";
  return (
    <div className="flex flex-col items-center gap-3">
      <LoginButton next={next} />
      {error && <p className="text-sm text-coral">Inloggen is niet gelukt. Probeer het nog eens.</p>}
      {/* TEST-LOGIN: remove before release */}
      {TEST_LOGIN_ENABLED && <TestLogin next={next} failed={params.error === "test"} />}
    </div>
  );
}

// TEST-LOGIN: remove before release.
function TestLogin({ next, failed }: { next: string; failed: boolean }) {
  return (
    <form action={signInAsTester} className="mt-6 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-sun/40 p-4">
      <p className="text-xs font-semibold tracking-wide text-sun uppercase">Alleen in development</p>
      <input type="hidden" name="next" value={next} />
      <div className="flex gap-2">
        <input
          name="name"
          placeholder="Testnaam"
          maxLength={20}
          className="rounded-xl bg-ink-900 px-3 py-2 outline-none ring-1 ring-white/10 focus:ring-sun"
        />
        <button className="rounded-xl bg-ink-700 px-4 py-2 font-display font-semibold hover:bg-ink-700/70">Speel als tester</button>
      </div>
      {failed && (
        <p className="max-w-xs text-center text-xs text-coral">
          Testlogin mislukt. Staat &quot;Allow anonymous sign-ins&quot; aan in Supabase (Authentication → Sign In / Providers)?
        </p>
      )}
    </form>
  );
}

function LoginButton({ next }: { next: string }) {
  return (
    <form action={signInWithDiscord}>
      <input type="hidden" name="next" value={next} />
      <button
        type="submit"
        className="flex items-center gap-3 rounded-2xl bg-[#5865F2] px-6 py-3 font-display text-lg font-semibold text-white shadow-lg shadow-black/30 transition hover:-translate-y-0.5 hover:bg-[#4752c4]"
      >
        <DiscordIcon />
        Login via Discord mensjes
      </button>
    </form>
  );
}

function DiscordIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.4C.6 9 .1 13.6.3 18.1a19.9 19.9 0 0 0 6 3l1.3-2a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12 0l.5.4c-.6.4-1.3.7-2 1l1.3 2a19.8 19.8 0 0 0 6-3c.4-5.2-.8-9.8-3.6-13.7ZM8.5 15.3c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm7 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z" />
    </svg>
  );
}
