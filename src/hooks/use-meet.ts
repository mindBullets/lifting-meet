"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { MeetState } from "@/lib/meet";
import {
  ensureMeetStore,
  getMeetSnapshot,
  replaceMeet,
  subscribeMeet,
  updateMeet,
} from "@/lib/meet-store";

/**
 * `initialState` is what the server read out of Postgres. It seeds the store on
 * first render and doubles as the server snapshot, so the markup React builds on
 * the server and the one it builds while hydrating are the same.
 */
export function useMeet(initialState: MeetState) {
  const router = useRouter();

  ensureMeetStore(initialState);

  const state = useSyncExternalStore(
    subscribeMeet,
    getMeetSnapshot,
    useCallback(() => initialState, [initialState]),
  );

  const update = useCallback(
    (fn: (currentState: MeetState) => MeetState) => updateMeet(fn),
    [],
  );

  /**
   * Throw away local edits and take the database's word for it. Once writes are
   * durable this becomes a plain refresh; today it is also how a scorekeeper
   * undoes a session that went sideways.
   */
  const reload = useCallback(() => {
    replaceMeet(initialState);
    router.refresh();
  }, [initialState, router]);

  return { state, update, reload };
}
