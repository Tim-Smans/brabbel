import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/auth";
import { LocalGame } from "./LocalGame";

export default function LocalPlayPage() {
  return (
    <main className="flex flex-1 flex-col">
      <Header mode="locked" />
      <Suspense fallback={null}>
        <Game />
      </Suspense>
    </main>
  );
}

async function Game() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <LocalGame defaultName={user.displayName} />;
}
