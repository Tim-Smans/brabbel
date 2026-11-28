import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export default function MePage() {
  return (
    <Suspense fallback={null}>
      <GoToProfile />
    </Suspense>
  );
}

async function GoToProfile(): Promise<null> {
  const user = await getCurrentUser();
  redirect(user ? `/u/${user.username}` : "/login");
}
