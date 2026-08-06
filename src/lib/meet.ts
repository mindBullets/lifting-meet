// Shared meet logic for both /a and /b. Pure functions over MeetState; the
// routes differ only in how they present this, never in what it means.

export const LIFTS = ["squat", "bench", "deadlift"] as const;
export type LiftKey = (typeof LIFTS)[number];

export const LIFT_LABEL: Record<LiftKey, string> = {
  squat: "Squat",
  bench: "Bench",
  deadlift: "Deadlift",
};

export const LIFT_SHORT: Record<LiftKey, string> = {
  squat: "SQ",
  bench: "BP",
  deadlift: "DL",
};

export type AttemptResult = "good" | "no" | null;
export type AttemptIndex = 0 | 1 | 2;

export type Attempt = {
  weight: number | null;
  result: AttemptResult;
};

export type Lifter = {
  id: string;
  name: string;
  bw: number;
  division: string;
  lifts: Record<LiftKey, Attempt[]>;
};

export type LogEntry = {
  lifterId: string;
  lift: LiftKey;
  attempt: AttemptIndex;
  result: "good" | "no";
  at: string;
};

export type MeetState = {
  meetName: string;
  flight: string;
  currentLift: LiftKey;
  lifters: Lifter[];
  history: LogEntry[];
  backedUpAt: string | null;
};

/* -------------------------------------------------------------------------- */
/* Seed                                                                       */
/* -------------------------------------------------------------------------- */

type SeedAttempt = [number | null, AttemptResult];
type SeedLifter = {
  name: string;
  bw: number;
  division: string;
  squat: [SeedAttempt, SeedAttempt, SeedAttempt];
};

// Patched from the handoff so the stated narrative and the ordering rule agree:
// Alex missed the repeat at 185 and has not declared a third, Lena has not
// declared a third, and Priya jumps to 240 after missing 230. That puts Dana on
// the platform at 225 with Maya's 235 next, exactly as the acceptance describes.
const SEED: SeedLifter[] = [
  { name: "Priya Nair", bw: 143.8, division: "W148", squat: [[215, "good"], [230, "no"], [240, null]] },
  { name: "Alex Wu", bw: 162.4, division: "W165", squat: [[185, "no"], [185, "no"], [null, null]] },
  { name: "Dana Reyes", bw: 146.2, division: "W148", squat: [[205, "good"], [225, null], [null, null]] },
  { name: "Maya Kim", bw: 158.9, division: "W165", squat: [[235, null], [null, null], [null, null]] },
  { name: "Jorge Pena", bw: 189.3, division: "M198", squat: [[315, "good"], [345, null], [null, null]] },
  { name: "Sam Torres", bw: 214.6, division: "M220", squat: [[365, null], [null, null], [null, null]] },
  { name: "Lena Brooks", bw: 121.7, division: "W123", squat: [[135, "good"], [150, "good"], [null, null]] },
  { name: "Omar Diaz", bw: 218.9, division: "M242", squat: [[405, "good"], [425, null], [null, null]] },
];

const emptyLift = (): Attempt[] => [
  { weight: null, result: null },
  { weight: null, result: null },
  { weight: null, result: null },
];

const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, "-");

export function seedState(): MeetState {
  return {
    meetName: "Origin Winter Open",
    flight: "Flight A",
    currentLift: "squat",
    backedUpAt: null,
    history: [],
    lifters: SEED.map((s) => ({
      id: slug(s.name),
      name: s.name,
      bw: s.bw,
      division: s.division,
      lifts: {
        squat: s.squat.map(([weight, result]) => ({ weight, result })),
        bench: emptyLift(),
        deadlift: emptyLift(),
      },
    })),
  };
}

/* -------------------------------------------------------------------------- */
/* Derived: lifting order                                                     */
/* -------------------------------------------------------------------------- */

export type QueueItem = {
  lifter: Lifter;
  lift: LiftKey;
  attempt: AttemptIndex;
  weight: number;
};

export const isPending = (a: Attempt) => a.result === null;
export const isDeclared = (a: Attempt) => a.weight !== null;

/**
 * Every pending attempt in the current lift that has a declared weight, lightest
 * first. Ties break by attempt number, then by lower bodyweight. Attempts with no
 * declared weight are not in the running at all.
 */
export function getQueue(state: MeetState): QueueItem[] {
  const items: QueueItem[] = [];

  for (const lifter of state.lifters) {
    const attempts = lifter.lifts[state.currentLift];
    attempts.forEach((attempt, i) => {
      if (isPending(attempt) && isDeclared(attempt)) {
        items.push({
          lifter,
          lift: state.currentLift,
          attempt: i as AttemptIndex,
          weight: attempt.weight as number,
        });
      }
    });
  }

  return items.sort(
    (a, b) =>
      a.weight - b.weight ||
      a.attempt - b.attempt ||
      a.lifter.bw - b.lifter.bw,
  );
}

export const getUpNow = (state: MeetState): QueueItem | null =>
  getQueue(state)[0] ?? null;

export const getUpNext = (state: MeetState): QueueItem | null =>
  getQueue(state)[1] ?? null;

/**
 * A lifter's next unresolved attempt in a lift, declared or not. This is what the
 * ledger's keyboard actions operate on for whichever row is active.
 */
export function nextPendingIndex(
  lifter: Lifter,
  lift: LiftKey,
): AttemptIndex | null {
  const i = lifter.lifts[lift].findIndex(isPending);
  return i === -1 ? null : (i as AttemptIndex);
}

/** True when this exact cell is the attempt on the platform. */
export function isUpNow(
  upNow: QueueItem | null,
  lifterId: string,
  lift: LiftKey,
  attempt: number,
) {
  return (
    !!upNow &&
    upNow.lifter.id === lifterId &&
    upNow.lift === lift &&
    upNow.attempt === attempt
  );
}

/* -------------------------------------------------------------------------- */
/* Derived: best, total, standings                                            */
/* -------------------------------------------------------------------------- */

/** Heaviest good attempt in a lift, or null if nothing has been made yet. */
export function bestFor(lifter: Lifter, lift: LiftKey): number | null {
  const made = lifter.lifts[lift]
    .filter((a) => a.result === "good" && a.weight !== null)
    .map((a) => a.weight as number);
  return made.length ? Math.max(...made) : null;
}

/** Sum of the bests across all three lifts. Null when nothing has been made. */
export function totalFor(lifter: Lifter): number | null {
  const bests = LIFTS.map((lift) => bestFor(lifter, lift)).filter(
    (b): b is number => b !== null,
  );
  return bests.length ? bests.reduce((sum, b) => sum + b, 0) : null;
}

export type Standing = {
  rank: number;
  lifter: Lifter;
  total: number | null;
};

/** Lifters in one division, ranked by total. Tie goes to the lower bodyweight. */
export function standingsFor(state: MeetState, division: string): Standing[] {
  return state.lifters
    .filter((l) => l.division === division)
    .sort((a, b) => (totalFor(b) ?? 0) - (totalFor(a) ?? 0) || a.bw - b.bw)
    .map((lifter, i) => ({ rank: i + 1, lifter, total: totalFor(lifter) }));
}

/* -------------------------------------------------------------------------- */
/* Transitions                                                                */
/* -------------------------------------------------------------------------- */

const clone = (state: MeetState): MeetState => structuredClone(state);

const findLifter = (state: MeetState, lifterId: string) =>
  state.lifters.find((l) => l.id === lifterId);

/**
 * Record a result against one attempt. Up-now advances on its own because the
 * order is derived: a logged attempt is no longer pending, so it leaves the queue.
 */
export function logResult(
  state: MeetState,
  lifterId: string,
  lift: LiftKey,
  attempt: AttemptIndex,
  result: "good" | "no",
  now: Date = new Date(),
): MeetState {
  const next = clone(state);
  const lifter = findLifter(next, lifterId);
  if (!lifter) return state;

  const target = lifter.lifts[lift][attempt];
  if (!target || target.weight === null || !isPending(target)) return state;

  target.result = result;
  next.history.push({
    lifterId,
    lift,
    attempt,
    result,
    at: now.toISOString(),
  });
  next.backedUpAt = now.toISOString();

  return next;
}

/** Reverse the most recent logged result. The attempt returns to the queue. */
export function undo(state: MeetState, now: Date = new Date()): MeetState {
  if (!state.history.length) return state;

  const next = clone(state);
  const last = next.history.pop() as LogEntry;
  const lifter = findLifter(next, last.lifterId);
  if (lifter) lifter.lifts[last.lift][last.attempt].result = null;
  next.backedUpAt = now.toISOString();

  return next;
}

/** Change a pending attempt's weight. The order recomputes on the next read. */
export function setWeight(
  state: MeetState,
  lifterId: string,
  lift: LiftKey,
  attempt: AttemptIndex,
  weight: number | null,
): MeetState {
  const next = clone(state);
  const lifter = findLifter(next, lifterId);
  if (!lifter) return state;

  const target = lifter.lifts[lift][attempt];
  if (!target || !isPending(target)) return state;

  target.weight = weight !== null && Number.isFinite(weight) && weight > 0 ? weight : null;
  return next;
}

/** The entry undo would reverse next, for labelling the control. */
export const lastLogged = (state: MeetState): LogEntry | null =>
  state.history[state.history.length - 1] ?? null;

/* -------------------------------------------------------------------------- */
/* Formatting                                                                 */
/* -------------------------------------------------------------------------- */

export function formatClock(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const h = d.getHours() % 12 || 12;
  return `${h}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export const formatWeight = (w: number | null) => (w === null ? "—" : String(w));

export const attemptLabel = (lift: LiftKey, attempt: number) =>
  `${LIFT_LABEL[lift]} ${attempt + 1}`;
