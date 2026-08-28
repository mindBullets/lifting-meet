// Shared meet logic. Pure functions over MeetState — no fetching, no storage,
// no React. The database holds the facts; every derived number a scorekeeper
// reads is computed here, once, so a rule like "a tie goes to the lower
// bodyweight" cannot drift between the laptop and the projection screen.

import type { Units } from "@/lib/bar";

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
  /** attempts.id — what a write will PATCH once the outbox exists. */
  id: string;
  weight: number | null;
  result: AttemptResult;
  /**
   * When it was judged. This is the record of the order the room actually
   * lifted in, which is what locks the board once an attempt is taken.
   */
  loggedAt: string | null;
};

export type DivisionRef = {
  id: string;
  code: string;
  label: string;
  sex: string;
  /** Null means superheavyweight — no upper bound. */
  weightClassMax: number | null;
  ageCategory: string;
  orderIndex: number;
};

/**
 * "W123" — the pound name of the class.
 *
 * Deliberately not derived here. weight_class_max holds the sanctioned ceiling
 * in kilograms, so computing a label from it in the client would print W70. The
 * database already wrote the pound name into the code, and the code is the
 * label.
 */
export const weightClass = (d: DivisionRef): string => d.code.split("-")[0];

export type Platform = {
  id: string;
  name: string;
  number: number;
  currentFlightId: string | null;
  currentLift: LiftKey;
};

export type Flight = {
  id: string;
  name: string;
  orderIndex: number;
  platformId: string;
};

export type Lifter = {
  id: string;
  name: string;
  /** Which flight this lifter is in. The grid shows one flight at a time. */
  flightId: string;
  /** Drawn at weigh-in. The tiebreak within a round. */
  lot: number | null;
  /** Rack pin for squat and bench. Deadlift has no rack. */
  rackHeight: { squat: number | null; bench: number | null };
  /** Null until weigh-in. */
  bw: number | null;
  /**
   * Every division this lifter places in: Open always, plus an age band when
   * one applies. Ids rather than objects, so a division's label lives in one
   * place on the state and cannot go stale per lifter.
   */
  divisionIds: string[];
  /** The one the rail shows. Defaults to Open, stored per entry. */
  primaryDivisionId: string | null;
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
  meetId: string;
  meetName: string;
  /**
   * The unit the meet is run in. Weights are stored as entered and never
   * converted: a meet is announced, judged and recorded in one unit, and
   * reinterpreting a stored 140 as kilograms would change a lifter's total
   * from the number the room heard.
   */
  units: Units;
  /**
   * Platforms run independently: one can be on its third squat flight while
   * another has moved to bench. So the pointer to what is happening now belongs
   * to the platform, and a scorekeeper works one at a time.
   */
  platforms: Platform[];
  flights: Flight[];
  platformId: string | null;
  /**
   * What you are looking at. Defaults to what is running, and anyone may point
   * it elsewhere — a spectator browsing the next flight changes nothing for
   * anyone else.
   */
  flightId: string | null;
  currentLift: LiftKey;
  /** What is actually on the platform. Only staff move these. */
  liveFlightId: string | null;
  liveLift: LiftKey;
  divisions: DivisionRef[];
  lifters: Lifter[];
  history: LogEntry[];
  backedUpAt: string | null;
};

/* -------------------------------------------------------------------------- */
/* Divisions                                                                  */
/* -------------------------------------------------------------------------- */

export const divisionById = (
  state: MeetState,
  id: string | null,
): DivisionRef | null =>
  id ? (state.divisions.find((d) => d.id === id) ?? null) : null;

/** The division the rail and the grid's division column show. */
export const primaryDivision = (state: MeetState, lifter: Lifter) =>
  divisionById(state, lifter.primaryDivisionId);

/**
 * Every division a lifter places in, most specific first.
 *
 * Open holds every lifter in the class, so it identifies nobody; the age band
 * is the narrower field and the one a lifter is likelier to place in. Ordering
 * by specificity means the default standings are the meaningful ones.
 */
export const divisionsOf = (state: MeetState, lifter: Lifter): DivisionRef[] =>
  lifter.divisionIds
    .map((id) => divisionById(state, id))
    .filter((d): d is DivisionRef => d !== null)
    .sort(
      (a, b) =>
        Number(a.ageCategory === "open") - Number(b.ageCategory === "open") ||
        a.orderIndex - b.orderIndex,
    );

/** The narrowest division a lifter is in, which is the one worth defaulting to. */
export const mostSpecificDivision = (
  state: MeetState,
  lifter: Lifter,
): DivisionRef | null => divisionsOf(state, lifter)[0] ?? null;

/**
 * "masters_1" as a scoreboard reads "Masters 1". The full USAPL ladder, so a
 * category never falls through to its raw key.
 */
const AGE_LABELS: Record<string, string> = {
  open: "Open",
  youth_1: "Youth 1",
  youth_2: "Youth 2",
  youth_3: "Youth 3",
  teen_1: "Teen 1",
  teen_2: "Teen 2",
  teen_3: "Teen 3",
  junior: "Junior",
  masters_1: "Masters 1",
  masters_2: "Masters 2",
  masters_3: "Masters 3",
  masters_4: "Masters 4",
  masters_5: "Masters 5",
  masters_6: "Masters 6",
  masters_7: "Masters 7",
};

/**
 * A badge naming one whole division: "W123 Teen 3", "W123 Open".
 *
 * Every USAPL division carries its weight class — Open 56 kg and Open 60 kg are
 * separate boards with separate winners — so the class is part of the name, not
 * a prefix to be factored out and mentally redistributed across the badges
 * beside it. Each badge stands alone.
 */
export const categoryLabel = (d: DivisionRef): string =>
  `${weightClass(d)} ${ageLabel(d.ageCategory)}`;

export const ageLabel = (category: string): string =>
  AGE_LABELS[category] ??
  category.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * What the grid's narrow division column shows: the lifter's weight class, plus
 * a count when they place in more than one division. Every division a lifter is
 * in shares the same weight class, so the class is the stable part and the
 * count is what says "there is a second board for this person".
 */
export function divisionLabel(state: MeetState, lifter: Lifter): string {
  const primary = primaryDivision(state, lifter);
  if (!primary) return "—";
  const extra = lifter.divisionIds.length - 1;
  const cls = weightClass(primary);
  return extra > 0 ? `${cls} +${extra}` : cls;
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

/** Lifters with no bodyweight sort last on a tie rather than first. */
const bwOrder = (l: Lifter) => l.bw ?? Number.POSITIVE_INFINITY;

/** The flight being viewed. */
export const currentFlight = (state: MeetState): Flight | null =>
  state.flights.find((f) => f.id === state.flightId) ?? null;

/** True when the view has been pointed away from what is on the platform. */
export const isViewingLive = (state: MeetState): boolean =>
  state.flightId === state.liveFlightId && state.currentLift === state.liveLift;

/** Flights that run on the selected platform, in running order. */
export const flightsOnPlatform = (state: MeetState): Flight[] =>
  state.flights.filter((f) => f.platformId === state.platformId);

/**
 * Only the flight on the platform. Two flights are never on the bar at once, so
 * a lifter waiting in flight B must not appear in flight A's lifting order.
 */
export const liftersInFlight = (state: MeetState): Lifter[] =>
  state.lifters.filter((l) => l.flightId === state.flightId);

/** Lot is the meet's own tiebreak; bodyweight and name only settle a gap in it. */
const lotOrder = (l: Lifter) => l.lot ?? Number.POSITIVE_INFINITY;

/**
 * The round on the bar: the lowest attempt number still holding a declared,
 * unresolved attempt in this flight and lift.
 *
 * A meet runs in rounds. Everyone takes a first attempt before anyone takes a
 * second, so an attempt is not merely "pending and lighter" — it has to belong
 * to the round the room is actually on. Derived, not stored, so it advances by
 * itself the moment the last attempt of a round is scored.
 */
export function currentRound(state: MeetState): AttemptIndex | null {
  const lifters = liftersInFlight(state);
  for (const i of [0, 1, 2] as AttemptIndex[]) {
    const open = lifters.some((l) => {
      const a = l.lifts[state.currentLift][i];
      return a && isDeclared(a) && isPending(a);
    });
    if (open) return i;
  }
  return null;
}

/**
 * The lifting order for that round: lightest first, then by lot.
 *
 * Only this round. A lifter who has already declared a third attempt is not in
 * the running while the room is on first attempts. A lifter with no weight
 * declared for this round is skipped rather than waited for — they hold nobody
 * up, and their cell reads as nothing attempted.
 */
export function getQueue(state: MeetState): QueueItem[] {
  const round = currentRound(state);
  if (round === null) return [];

  const items: QueueItem[] = [];
  for (const lifter of liftersInFlight(state)) {
    const attempt = lifter.lifts[state.currentLift][round];
    if (attempt && isDeclared(attempt) && isPending(attempt)) {
      items.push({
        lifter,
        lift: state.currentLift,
        attempt: round,
        weight: attempt.weight as number,
      });
    }
  }

  return items.sort(
    (a, b) =>
      a.weight - b.weight ||
      lotOrder(a.lifter) - lotOrder(b.lifter) ||
      bwOrder(a.lifter) - bwOrder(b.lifter) ||
      a.lifter.name.localeCompare(b.lifter.name),
  );
}

/**
 * The order the board shows for the round on the bar.
 *
 * Ascending by this round's weight — the order lifters will be called — but
 * only for attempts still to come. Once an attempt has been judged its place is
 * a record of what happened, so it is held by the moment it was judged and
 * nothing later can move it: not a corrected weight on an earlier attempt, not
 * a change further down the round. Lifters with nothing declared for the round
 * sit at the bottom; they are not in it.
 */
export function roundOrder(state: MeetState): Lifter[] {
  const round = currentRound(state);
  const lifters = liftersInFlight(state);

  // Between rounds there is no order to hold, so fall back to something stable.
  if (round === null) {
    return [...lifters].sort(
      (a, b) => lotOrder(a) - lotOrder(b) || a.name.localeCompare(b.name),
    );
  }

  const rank = (l: Lifter) => {
    const a = l.lifts[state.currentLift][round];
    if (!a || !isDeclared(a)) return 2; // not in this round
    return isPending(a) ? 1 : 0; // still to come, or already taken
  };

  return [...lifters].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;

    const aa = a.lifts[state.currentLift][round];
    const bb = b.lifts[state.currentLift][round];

    // Taken: the clock decides, and it cannot be argued with afterwards.
    if (ra === 0) {
      return (
        (aa?.loggedAt ?? "").localeCompare(bb?.loggedAt ?? "") ||
        lotOrder(a) - lotOrder(b)
      );
    }

    // Still to come: lightest first, exactly as they will be called.
    if (ra === 1) {
      return (
        (aa?.weight ?? 0) - (bb?.weight ?? 0) ||
        lotOrder(a) - lotOrder(b) ||
        a.name.localeCompare(b.name)
      );
    }

    return lotOrder(a) - lotOrder(b) || a.name.localeCompare(b.name);
  });
}

export const getUpNow = (state: MeetState): QueueItem | null =>
  getQueue(state)[0] ?? null;

export const getUpNext = (state: MeetState): QueueItem | null =>
  getQueue(state)[1] ?? null;

/**
 * A lifter's next unresolved attempt in a lift, declared or not.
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

/* -------------------------------------------------------------------------- */
/* Wilks                                                                      */
/* -------------------------------------------------------------------------- */

const LB_PER_KG = 2.2046226218;

/**
 * Wilks-2, the 2020 revision.
 *
 * Taken from the published table, not from memory: the numerator is 600 rather
 * than the original 500, and every coefficient differs. The revision rebalanced
 * men against women and pulled the extreme bodyweight classes back into line
 * with the middle ones, which is exactly the range the old curve misbehaved in.
 *
 * Source: en.wikipedia.org/wiki/Wilks_coefficient, cross-checked against the
 * IPF's 2020 formula evaluation report.
 */
const WILKS2_COEFFS = {
  m: [
    47.46178854, 8.472061379, 0.07369410346, -0.001395833811,
    7.07665973070743e-6, -1.20804336482315e-8,
  ],
  f: [
    -125.4255398, 13.71219419, -0.03307250631, -0.001050400051,
    9.38773881462799e-6, -2.3334613884954e-8,
  ],
} as const;

/**
 * Where each fitted polynomial stops behaving.
 *
 * These are fits over the bodyweights that actually compete, and outside that
 * range they diverge: the men's curve turns back upward past 203.8 kg, and the
 * women's past 158.1 kg, with its denominator crossing zero at 222.6 kg — which
 * would hand a superheavyweight a negative coefficient. Clamping holds the
 * heaviest lifters at the smallest legitimate coefficient, which is the right
 * direction anyway: they get the least handicap, never a growing one.
 */
const WILKS2_MAX_KG = { m: 203.8, f: 158.1 } as const;

/** Bodyweight coefficient: smaller lifters score higher on the same total. */
export function wilksCoefficient(sex: string, bodyweightLb: number): number | null {
  const key = sex === "f" ? "f" : "m";
  const c = WILKS2_COEFFS[key];
  const raw = bodyweightLb / LB_PER_KG;
  if (!Number.isFinite(raw) || raw <= 0) return null;
  const x = Math.min(raw, WILKS2_MAX_KG[key]);
  const denom =
    c[0] + c[1] * x + c[2] * x ** 2 + c[3] * x ** 3 + c[4] * x ** 4 + c[5] * x ** 5;
  return denom <= 0 ? null : 600 / denom;
}

/**
 * A lifter's Wilks-2 score: total, normalised for bodyweight.
 *
 * Used to settle a tie, not to decide the division. Within a weight class the
 * heaviest total wins outright; Wilks only speaks when two totals are equal,
 * and then the lighter lifter takes it.
 */
export function wilksFor(state: MeetState, lifter: Lifter): number | null {
  const total = totalFor(lifter);
  if (total === null || lifter.bw === null) return null;
  const sex = primaryDivision(state, lifter)?.sex ?? "m";
  const coeff = wilksCoefficient(sex, lifter.bw);
  if (coeff === null) return null;
  return (total / LB_PER_KG) * coeff;
}

export type Standing = {
  rank: number;
  lifter: Lifter;
  total: number | null;
  wilks: number | null;
};

/**
 * Lifters in one division, ranked by total, with Wilks settling a tie.
 *
 * Everyone in a division shares a weight class, so the heaviest total wins on
 * its own merits — Wilks is not what decides the placing, it is what separates
 * two lifters who put up the same number. The lighter of them takes it, which
 * is what the coefficient encodes.
 *
 * Takes a division id rather than a code because a lifter belongs to several:
 * the same total places second in Open and first in Masters 1, since the field
 * is different. Ranking is per division, never per lifter.
 */
export function standingsFor(state: MeetState, divisionId: string): Standing[] {
  // Deliberately not scoped to the flight. A division is contested across the
  // whole meet, so flighting must not change who is winning it.
  return state.lifters
    .filter((l) => l.divisionIds.includes(divisionId))
    .sort(
      (a, b) =>
        (totalFor(b) ?? 0) - (totalFor(a) ?? 0) ||
        (wilksFor(state, b) ?? 0) - (wilksFor(state, a) ?? 0) ||
        bwOrder(a) - bwOrder(b),
    )
    .map((lifter, i) => ({
      rank: i + 1,
      lifter,
      total: totalFor(lifter),
      wilks: wilksFor(state, lifter),
    }));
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
  if (!target || target.weight === null) return state;

  // Correcting a judged attempt keeps its original time: that is what holds a
  // lifter's place in the round they actually lifted in.
  target.loggedAt = target.loggedAt ?? now.toISOString();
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

/**
 * Send one attempt back to pending.
 *
 * Distinct from undo, which reverses whatever happened last. This reaches a
 * named attempt, which is what a correction to an earlier round needs, and it
 * drops the judging time with it — the attempt has not been taken now.
 */
export function clearResult(
  state: MeetState,
  lifterId: string,
  lift: LiftKey,
  attempt: AttemptIndex,
): MeetState {
  const next = clone(state);
  const lifter = findLifter(next, lifterId);
  if (!lifter) return state;

  const target = lifter.lifts[lift][attempt];
  if (!target || target.result === null) return state;

  target.result = null;
  target.loggedAt = null;
  next.history = next.history.filter(
    (h) => !(h.lifterId === lifterId && h.lift === lift && h.attempt === attempt),
  );
  return next;
}

/** Change an attempt's weight. The order recomputes on the next read. */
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
  if (!target) return state;

  const parsed =
    weight !== null && Number.isFinite(weight) && weight > 0 ? weight : null;

  // A result with no weight behind it is not a state the database will hold,
  // so clearing the weight of a scored attempt is refused here too.
  if (parsed === null && target.result !== null) return state;

  target.weight = parsed;
  return next;
}

/**
 * Fold a row the server sent us into local state, addressed by attempt id.
 *
 * Idempotent on purpose: our own writes come back to us over the same channel,
 * and applying a change we already made has to be a no-op. Returning the exact
 * same object when nothing differs also keeps React from re-rendering the grid
 * on every echo.
 */
export function applyRemoteAttempt(
  state: MeetState,
  attemptId: string,
  weight: number | null,
  result: AttemptResult,
): MeetState {
  for (const lifter of state.lifters) {
    for (const lift of LIFTS) {
      const index = lifter.lifts[lift].findIndex((a) => a.id === attemptId);
      if (index === -1) continue;

      const current = lifter.lifts[lift][index];
      if (current.weight === weight && current.result === result) return state;

      const next = clone(state);
      const target = next.lifters.find((l) => l.id === lifter.id)!.lifts[lift][
        index
      ];
      target.weight = weight;
      target.result = result;
      return next;
    }
  }
  return state;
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

/** The rack pin for the lift on the board. Deadlift has no rack. */
export const rackHeightFor = (lifter: Lifter, lift: LiftKey): number | null =>
  lift === "deadlift" ? null : lifter.rackHeight[lift];

export const formatBw = (bw: number | null) =>
  bw === null ? "—" : bw.toFixed(1);

export const formatWilks = (w: number | null) =>
  w === null ? "—" : w.toFixed(1);

/** "SQ Best" — the heaviest made lift of the one on the board. */
export const bestLabel = (lift: LiftKey) => `${LIFT_SHORT[lift]} Best`;

/**
 * "Flight A" reads as "A" once it sits under a control labelled FLIGHT. Keeps
 * whatever the name is when it does not follow that pattern.
 */
export const shortName = (name: string): string => {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : name;
};

export const attemptLabel = (lift: LiftKey, attempt: number) =>
  `${LIFT_LABEL[lift]} ${attempt + 1}`;
