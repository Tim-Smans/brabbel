"use client";
import { useEffect, useRef } from "react";
import { createSupabaseBrowser } from "@/lib/supabase/client";

/**
 * Calls `onPing` when the server broadcasts an update on `topic`, and when the
 * tab regains focus (in case a ping was missed while the laptop slept).
 */
export function useRealtimePing(topic: string, onPing: (payload: Record<string, unknown>) => void) {
  const callback = useRef(onPing);
  useEffect(() => {
    callback.current = onPing;
  });

  useEffect(() => {
    const supabase = createSupabaseBrowser();
    const channel = supabase
      .channel(topic)
      .on("broadcast", { event: "update" }, (message) => callback.current((message.payload as Record<string, unknown>) ?? {}))
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === "visible") callback.current({});
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      supabase.removeChannel(channel);
    };
  }, [topic]);
}
