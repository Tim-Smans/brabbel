"use client";
import { useCallback, useEffect, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createSupabaseBrowser } from "@/lib/supabase/client";

type Handler = (payload: Record<string, unknown>) => void;

/**
 * Subscribe to server pings on `topic`. `handlers` maps event names to
 * callbacks; "update" is also called when the tab regains focus, in case a
 * ping was missed while the laptop slept.
 *
 * Use one hook per topic: two subscriptions to the same topic share a channel.
 *
 * Returns `send(event, payload)` to broadcast to the other clients on the
 * topic (not to yourself). Only send things everyone may see.
 */
export function useRealtime(topic: string, handlers: Record<string, Handler>) {
  const ref = useRef(handlers);
  const channelRef = useRef<RealtimeChannel | null>(null);
  useEffect(() => {
    ref.current = handlers;
  });
  const events = Object.keys(handlers).sort().join(",");

  useEffect(() => {
    const supabase = createSupabaseBrowser();
    let channel = supabase.channel(topic);
    for (const event of events.split(",")) {
      channel = channel.on("broadcast", { event }, (message) => ref.current[event]?.((message.payload as Record<string, unknown>) ?? {}));
    }
    channel.subscribe();
    channelRef.current = channel;

    const onVisible = () => {
      if (document.visibilityState === "visible") ref.current.update?.({});
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [topic, events]);

  return useCallback((event: string, payload: Record<string, unknown>) => {
    void channelRef.current?.send({ type: "broadcast", event, payload }).catch(() => {});
  }, []);
}

/** Shorthand for the common case: refetch on "update". */
export function useRealtimePing(topic: string, onPing: Handler) {
  useRealtime(topic, { update: onPing });
}
