import { type MeetState, seedState } from "@/archive/lib/meet";
import { readMeet, writeMeet, type RouteKey } from "@/archive/lib/storage";

/**
 * Each route's meet lives in a small external store rather than component state.
 * That lets the server and the hydrating client agree on the seed while the
 * browser's saved session takes over immediately afterwards, with no effect
 * writing state back into React.
 */

// Stable identity, deterministic content: what the server renders, and what the
// client renders on its very first pass so hydration matches.
const SERVER_SNAPSHOT = seedState();

type Store = {
  state: MeetState;
  listeners: Set<() => void>;
};

const stores = new Map<RouteKey, Store>();

/** The backup chip is wall-clock, so it is only ever stamped in the browser. */
function stamp(state: MeetState): MeetState {
  if (state.backedUpAt || typeof window === "undefined") return state;
  return { ...state, backedUpAt: new Date().toISOString() };
}

function store(route: RouteKey): Store {
  let existing = stores.get(route);
  if (!existing) {
    existing = {
      state: stamp(readMeet(route) ?? seedState()),
      listeners: new Set(),
    };
    stores.set(route, existing);
  }
  return existing;
}

const notify = (s: Store) => s.listeners.forEach((cb) => cb());

export const getMeetSnapshot = (route: RouteKey) => store(route).state;

export const getMeetServerSnapshot = () => SERVER_SNAPSHOT;

export function subscribeMeet(route: RouteKey, cb: () => void) {
  const s = store(route);
  s.listeners.add(cb);
  return () => {
    s.listeners.delete(cb);
  };
}

export function updateMeet(
  route: RouteKey,
  fn: (current: MeetState) => MeetState,
) {
  const s = store(route);
  const next = fn(s.state);
  if (next === s.state) return;
  s.state = next;
  writeMeet(route, next);
  notify(s);
}

export function resetMeet(route: RouteKey) {
  const s = store(route);
  s.state = stamp(seedState());
  writeMeet(route, s.state);
  notify(s);
}
