"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  type AttemptIndex,
  type LiftKey,
  type MeetState,
  clearResult,
  lastLogged,
  logResult,
  setWeight,
  undo,
} from "@/lib/meet";
import {
  ensureMeetStore,
  getMeetSnapshot,
  replaceMeet,
  subscribeMeet,
  updateMeet,
} from "@/lib/meet-store";
import { type ConnectionState, subscribeToMeet } from "@/lib/realtime";
import {
  enqueue,
  getOutboxServerStatus,
  getOutboxStatus,
  startOutboxAutoFlush,
  subscribeOutbox,
} from "@/lib/outbox";

/**
 * `initialState` is what the server read out of Postgres. It seeds the store on
 * first render and doubles as the server snapshot, so the markup React builds on
 * the server and the one it builds while hydrating are the same.
 *
 * Every action applies its pure transition first and queues the write second.
 * That order is the whole point: the grid updates in the same frame as the tap,
 * and the network is somebody else's problem.
 */
export function useMeet(initialState: MeetState) {
  const router = useRouter();

  ensureMeetStore(initialState);

  const state = useSyncExternalStore(
    subscribeMeet,
    getMeetSnapshot,
    useCallback(() => initialState, [initialState]),
  );

  const outbox = useSyncExternalStore(
    subscribeOutbox,
    getOutboxStatus,
    getOutboxServerStatus,
  );

  useEffect(() => startOutboxAutoFlush(), []);

  // Anything another screen changes lands here without a refresh. Own echoes
  // are ignored while they are still queued, so a live update can never undo
  // the tap that is still on its way to the server.
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  useEffect(
    () => subscribeToMeet(initialState.meetId, setConnection),
    [initialState.meetId],
  );

  const attemptAt = useCallback(
    (lifterId: string, lift: LiftKey, index: AttemptIndex) =>
      getMeetSnapshot().lifters.find((l) => l.id === lifterId)?.lifts[lift][
        index
      ] ?? null,
    [],
  );

  const log = useCallback(
    (
      lifterId: string,
      lift: LiftKey,
      index: AttemptIndex,
      result: "good" | "no",
    ) => {
      const attempt = attemptAt(lifterId, lift, index);
      if (!attempt?.id) return;
      updateMeet((s) => logResult(s, lifterId, lift, index, result));
      enqueue({ kind: "log_result", attemptId: attempt.id, result });
    },
    [attemptAt],
  );

  const changeWeight = useCallback(
    (
      lifterId: string,
      lift: LiftKey,
      index: AttemptIndex,
      weight: number | null,
    ) => {
      const attempt = attemptAt(lifterId, lift, index);
      if (!attempt?.id) return;
      updateMeet((s) => setWeight(s, lifterId, lift, index, weight));
      enqueue({ kind: "set_weight", attemptId: attempt.id, weight });
    },
    [attemptAt],
  );

  /** Take a named attempt back to pending — a correction, not an undo. */
  const clearAttempt = useCallback(
    (lifterId: string, lift: LiftKey, index: AttemptIndex) => {
      const attempt = attemptAt(lifterId, lift, index);
      if (!attempt?.id) return;
      updateMeet((s) => clearResult(s, lifterId, lift, index));
      enqueue({ kind: "undo_result", attemptId: attempt.id });
    },
    [attemptAt],
  );

  const undoLast = useCallback(() => {
    const entry = lastLogged(getMeetSnapshot());
    if (!entry) return;
    const attempt = attemptAt(entry.lifterId, entry.lift, entry.attempt);
    if (!attempt?.id) return;
    updateMeet((s) => undo(s));
    enqueue({ kind: "undo_result", attemptId: attempt.id });
  }, [attemptAt]);

  /**
   * Take the database's word for it, discarding local state. Anything still in
   * the outbox is untouched — those writes are owed to the server regardless of
   * what this screen is showing.
   */
  const reload = useCallback(() => {
    replaceMeet(initialState);
    router.refresh();
  }, [initialState, router]);

  return {
    state,
    outbox,
    connection,
    log,
    changeWeight,
    clearAttempt,
    undoLast,
    reload,
  };
}
