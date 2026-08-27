"use client";

import { supabaseBrowser } from "@/lib/supabase";
import { applyRemoteAttempt } from "@/lib/meet";
import { updateMeet } from "@/lib/meet-store";
import { pendingAttemptIds } from "@/lib/outbox";

/**
 * Keep this screen in step with the database.
 *
 * This is what the whole backend was for. The projection screen is a stated
 * requirement, it is a second browser on a second display, and it is essentially
 * impossible without one — the same subscription also gives a second staff
 * laptop a live mirror of the meet, which is a far better failure story than a
 * file in a Drive folder.
 */

type AttemptPayload = {
  id?: string;
  weight?: number | string | null;
  result?: "good" | "no" | null;
};

const num = (v: number | string | null | undefined): number | null => {
  if (v === null || v === undefined) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

export type ConnectionState = "connecting" | "live" | "offline";

/**
 * @param readOnly when true, every server row is applied. The projection screen
 * has no local edits to protect, so it never needs the outbox guard.
 */
export function subscribeToMeet(
  meetId: string,
  onConnection: (state: ConnectionState) => void,
  readOnly = false,
): () => void {
  const supabase = supabaseBrowser();

  const channel = supabase
    .channel(`meet:${meetId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "attempts",
        filter: `meet_id=eq.${meetId}`,
      },
      (payload) => {
        const row = payload.new as AttemptPayload;
        if (!row?.id) return;

        // Our own writes come back over this channel. Applying a change we made
        // is harmless because applyRemoteAttempt is idempotent — but a row for
        // an attempt still sitting in the outbox is *older* than what the
        // scorekeeper is looking at, and applying it would undo their tap.
        if (!readOnly && pendingAttemptIds().has(row.id)) return;

        updateMeet((s) =>
          applyRemoteAttempt(s, row.id as string, num(row.weight), row.result ?? null),
        );
      },
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") onConnection("live");
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT")
        onConnection("offline");
      else onConnection("connecting");
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}
