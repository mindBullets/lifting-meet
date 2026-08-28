"use client";

import { supabaseBrowser } from "@/lib/supabase";

/**
 * A durable queue between the scorekeeper's thumb and the network.
 *
 * The brief's worst outcome is the tool dying mid-meet and staff going back to
 * Excel. Adding a database adds a new way for that to happen — the gym's wifi —
 * so the network sits off the path between a tap and the pixels changing. A
 * mutation is applied to local state immediately and queued here; the flusher
 * is the only thing that ever waits.
 *
 * Every item carries a client-generated id. When a request times out you cannot
 * know whether it landed, and a blind retry would log a lift twice; the id is
 * unique in meet_events, so the second delivery is recognised and ignored.
 */

export type Mutation =
  | { kind: "log_result"; attemptId: string; result: "good" | "no" }
  | { kind: "undo_result"; attemptId: string }
  | { kind: "set_weight"; attemptId: string; weight: number | null };

export type OutboxItem = {
  id: string;
  mutation: Mutation;
  queuedAt: string;
  tries: number;
  lastError: string | null;
};

/**
 * Why the queue stopped, when it has.
 *
 * "auth" is held, not lost: the same request succeeds once somebody signs in,
 * so the work waits. "rejected" is a rule the database will never accept, and
 * retrying it forever would wall off everything queued behind it.
 */
export type OutboxBlock = { kind: "auth" | "rejected"; reason: string };

export type OutboxStatus = {
  pending: number;
  sending: boolean;
  blocked: OutboxBlock | null;
  lastSyncedAt: string | null;
};

const KEY = "origin-meet:outbox";
const MAX_TRIES = 5;

/* -------------------------------------------------------------------------- */
/* Durable storage                                                            */
/* -------------------------------------------------------------------------- */

function read(): OutboxItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as OutboxItem[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(items: OutboxItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // A full store must never take the meet down. The queue degrades to
    // in-memory, which is still better than blocking the platform.
  }
}

/* -------------------------------------------------------------------------- */
/* Observable status                                                          */
/* -------------------------------------------------------------------------- */

let items: OutboxItem[] = [];
let sending = false;
let blocked: OutboxBlock | null = null;
let lastSyncedAt: string | null = null;
let loaded = false;

let status: OutboxStatus = {
  pending: 0,
  sending: false,
  blocked: null,
  lastSyncedAt: null,
};

const listeners = new Set<() => void>();

function publish() {
  // useSyncExternalStore compares by identity, so a new object only appears
  // when something actually changed.
  const next: OutboxStatus = {
    pending: items.length,
    sending,
    blocked,
    lastSyncedAt,
  };
  if (
    next.pending === status.pending &&
    next.sending === status.sending &&
    next.blocked?.kind === status.blocked?.kind &&
    next.blocked?.reason === status.blocked?.reason &&
    next.lastSyncedAt === status.lastSyncedAt
  ) {
    return;
  }
  status = next;
  listeners.forEach((cb) => cb());
}

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  items = read();
  publish();
}

export function subscribeOutbox(cb: () => void) {
  ensureLoaded();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export const getOutboxStatus = (): OutboxStatus => status;

const SERVER_STATUS: OutboxStatus = {
  pending: 0,
  sending: false,
  blocked: null,
  lastSyncedAt: null,
};
export const getOutboxServerStatus = (): OutboxStatus => SERVER_STATUS;

/* -------------------------------------------------------------------------- */
/* Queue                                                                      */
/* -------------------------------------------------------------------------- */

const newId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export function enqueue(mutation: Mutation) {
  ensureLoaded();
  items = [
    ...items,
    {
      id: newId(),
      mutation,
      queuedAt: new Date().toISOString(),
      tries: 0,
      lastError: null,
    },
  ];
  write(items);
  publish();
  void flush();
}

/* -------------------------------------------------------------------------- */
/* Flush                                                                      */
/* -------------------------------------------------------------------------- */

type SendOutcome = "sent" | "retry" | "hold" | "drop";

async function send(item: OutboxItem): Promise<{ outcome: SendOutcome; error?: string }> {
  const m = item.mutation;
  const { error } = await supabaseBrowser().rpc("apply_mutation", {
    p_kind: m.kind,
    p_attempt_id: m.attemptId,
    p_client_mutation_id: item.id,
    // Both have SQL defaults, so they are omitted rather than sent as null.
    // A cleared weight is the one case null is the actual value.
    ...(m.kind === "set_weight" ? { p_weight: m.weight ?? undefined } : {}),
    ...(m.kind === "log_result" ? { p_result: m.result } : {}),
  });

  if (!error) return { outcome: "sent" };

  // Not signed in, or signed in as someone who is not staff on this meet. This
  // is NOT permanent: the identical request succeeds the moment a session
  // appears, so the work is held rather than discarded. Dropping it here is
  // what silently lost a lift once, because the tap came before the sign-in.
  if (error.code === "42501") return { outcome: "hold", error: error.message };

  // A rule the database will never accept. Keeping it at the head would wall
  // off every attempt queued behind it for the rest of the meet.
  const permanent =
    error.code === "22023" || // invalid_parameter_value
    error.code === "P0002"; // no_data_found

  return { outcome: permanent ? "drop" : "retry", error: error.message };
}

export async function flush(): Promise<void> {
  ensureLoaded();
  if (sending || items.length === 0) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;

  sending = true;
  blocked = null;
  publish();

  try {
    // Strictly in order. Two edits to the same attempt must land in the order
    // the scorekeeper made them, so one in-flight request at a time.
    while (items.length > 0) {
      const head = items[0];
      const { outcome, error } = await send(head);

      if (outcome === "sent") {
        items = items.slice(1);
        lastSyncedAt = new Date().toISOString();
        write(items);
        publish();
        continue;
      }

      // Held in order until a session exists. Nothing is discarded.
      if (outcome === "hold") {
        blocked = {
          kind: "auth",
          reason: error ?? "Not signed in as staff for this meet.",
        };
        publish();
        return;
      }

      if (outcome === "drop") {
        items = items.slice(1);
        blocked = {
          kind: "rejected",
          reason: error ?? "The database rejected a change.",
        };
        write(items);
        publish();
        continue;
      }

      const tries = head.tries + 1;
      if (tries >= MAX_TRIES) {
        blocked = {
          kind: "rejected",
          reason: `Could not save after ${MAX_TRIES} tries: ${error ?? "unknown error"}`,
        };
        items = [{ ...head, tries, lastError: error ?? null }, ...items.slice(1)];
        write(items);
        publish();
        return;
      }

      items = [{ ...head, tries, lastError: error ?? null }, ...items.slice(1)];
      write(items);
      publish();
      return; // back off; a reconnect or the next mutation will try again
    }
  } finally {
    sending = false;
    publish();
  }
}

/**
 * Attempts with a local edit still owed to the server.
 *
 * Realtime must leave these alone. The server's row is by definition older than
 * what is queued here, so applying it would flip a scorekeeper's just-tapped
 * GOOD LIFT back to pending in front of the room.
 */
export function pendingAttemptIds(): Set<string> {
  ensureLoaded();
  return new Set(items.map((i) => i.mutation.attemptId));
}

/** Retry a queue that gave up, at the scorekeeper's request. */
export function retryOutbox() {
  ensureLoaded();
  items = items.map((i) => ({ ...i, tries: 0 }));
  blocked = null;
  write(items);
  publish();
  void flush();
}

/** Abandon queued work. Only ever offered behind an explicit confirmation. */
export function clearOutbox() {
  items = [];
  blocked = null;
  write(items);
  publish();
}

/** Retry whenever the browser says the network is back. */
export function startOutboxAutoFlush(): () => void {
  if (typeof window === "undefined") return () => {};
  ensureLoaded();
  const onOnline = () => void flush();
  window.addEventListener("online", onOnline);
  window.addEventListener("focus", onOnline);
  const timer = window.setInterval(() => void flush(), 15_000);

  // A held queue is waiting for exactly this. Signing in must drain it without
  // the scorekeeper being asked to do anything further.
  const { data: sub } = supabaseBrowser().auth.onAuthStateChange(() => {
    blocked = null;
    items = items.map((i) => ({ ...i, tries: 0 }));
    publish();
    void flush();
  });

  void flush();
  return () => {
    window.removeEventListener("online", onOnline);
    window.removeEventListener("focus", onOnline);
    window.clearInterval(timer);
    sub.subscription.unsubscribe();
  };
}
