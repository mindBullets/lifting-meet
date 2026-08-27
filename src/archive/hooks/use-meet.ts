"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { MeetState } from "@/archive/lib/meet";
import type { RouteKey } from "@/archive/lib/storage";
import {
  getMeetServerSnapshot,
  getMeetSnapshot,
  resetMeet,
  subscribeMeet,
  updateMeet,
} from "@/archive/lib/meet-store";

export function useMeet(route: RouteKey) {
  const subscribe = useCallback(
    (cb: () => void) => subscribeMeet(route, cb),
    [route],
  );
  const getSnapshot = useCallback(() => getMeetSnapshot(route), [route]);

  const state = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getMeetServerSnapshot,
  );

  const update = useCallback(
    (fn: (current: MeetState) => MeetState) => updateMeet(route, fn),
    [route],
  );

  const reset = useCallback(() => resetMeet(route), [route]);

  return { state, update, reset };
}
