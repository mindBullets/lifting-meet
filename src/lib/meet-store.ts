import type { MeetState } from "@/lib/meet";

/**
 * The meet lives in a small external store rather than component state, so the
 * grid, the rail and the footer all read one value and re-render together.
 *
 * The server renders from Postgres and hands that state down as a prop; the
 * store adopts it on first render, which is what keeps hydration honest — the
 * client's first snapshot is byte-identical to the server's.
 *
 * Phase 3 is the read path, so `updateMeet` only touches memory: an edit is
 * visible immediately and is gone on refresh. Phase 4 adds the outbox at the
 * marked seam, and that is what makes a write durable.
 */

type Store = {
  state: MeetState;
  listeners: Set<() => void>;
};

let store: Store | null = null;
let viewKey = "";

/**
 * Which server read this state came from: the meet, and the slice of it being
 * looked at.
 */
const keyOf = (s: MeetState) =>
  [s.meetId, s.platformId, s.flightId, s.currentLift].join("|");

/**
 * Seeds the store, and re-seeds it when the view moves.
 *
 * Local edits are optimistic, so the store deliberately outlives a re-render
 * and is not overwritten by every incoming prop. But switching flight, lift or
 * platform is a different server read, and keeping the old state there is what
 * made the pills look like they did nothing: the URL changed, fresh state
 * arrived, and the store ignored it.
 */
export function ensureMeetStore(initial: MeetState): Store {
  const key = keyOf(initial);
  if (!store) {
    store = { state: initial, listeners: new Set() };
    viewKey = key;
    return store;
  }
  if (key !== viewKey) {
    viewKey = key;
    store.state = initial;
    // Subscribers are notified from an effect, never mid-render.
    queueMicrotask(() => notify(store as Store));
  }
  return store;
}

const current = (): Store => {
  if (!store) {
    throw new Error(
      "The meet store was read before it was initialised. Render through " +
        "useMeet(initialState) so the server's state seeds it.",
    );
  }
  return store;
};

const notify = (s: Store) => s.listeners.forEach((cb) => cb());

export const getMeetSnapshot = (): MeetState => current().state;

export function subscribeMeet(cb: () => void) {
  const s = current();
  s.listeners.add(cb);
  return () => {
    s.listeners.delete(cb);
  };
}

export function updateMeet(fn: (currentState: MeetState) => MeetState) {
  const s = current();
  const next = fn(s.state);
  if (next === s.state) return;

  s.state = next;
  // ── Phase 4 seam: enqueue(mutation) goes here, before notify. Applying
  //    first and queueing second is what keeps the network off the path
  //    between a tap and the pixels changing.
  notify(s);
}

/** Adopt a freshly loaded meet, discarding anything local. */
export function replaceMeet(next: MeetState) {
  const s = current();
  s.state = next;
  notify(s);
}
