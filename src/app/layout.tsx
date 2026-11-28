import type { Metadata } from "next";
import { Fredoka, Nunito } from "next/font/google";
import { Suspense } from "react";
import { LiveLayer } from "@/components/social/LiveLayer";
import { getCurrentUser } from "@/lib/auth";
import "./globals.css";

const fredoka = Fredoka({ variable: "--font-fredoka", subsets: ["latin"] });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Brabbel",
  description: "Woorden leggen met je vrienden.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="nl" className={`${fredoka.variable} ${nunito.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <Suspense fallback={null}>
          <Live />
        </Suspense>
      </body>
    </html>
  );
}

/** Presence and invite toasts for logged-in players. */
async function Live() {
  const user = await getCurrentUser();
  return user ? <LiveLayer me={user.id} /> : null;
}
