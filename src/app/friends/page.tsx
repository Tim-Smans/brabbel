import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { getCurrentUser } from "@/lib/auth";
import { friendsOverview } from "@/lib/social";
import { FriendsManager } from "./FriendsManager";

export default function FriendsPage() {
  return (
    <main className="flex flex-1 flex-col">
      <Header />
      <div className="flex flex-1 justify-center p-8">
        <Suspense fallback={<p className="text-cream/50">Vrienden laden…</p>}>
          <Friends />
        </Suspense>
      </div>
    </main>
  );
}

async function Friends() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/friends");
  return <FriendsManager initial={await friendsOverview(user.id)} myUsername={user.username} />;
}
