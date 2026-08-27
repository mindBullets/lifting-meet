import { supabaseServer } from "@/lib/supabase";
import {
  LIFTS,
  type Attempt,
  type DivisionRef,
  type LiftKey,
  type Lifter,
  type MeetState,
} from "@/lib/meet";

/**
 * Read the live meet out of Postgres and shape it into the MeetState the grid
 * and the rail already consume.
 *
 * One round trip. PostgREST nests the whole meet through the foreign keys, so
 * there is no waterfall and no chance of the pieces disagreeing with each
 * other. Ordering is done here rather than in the query: the queue is derived
 * anyway, and sorting in one place is easier to reason about than sorting
 * spread across nested `order` parameters.
 */

/* -------------------------------------------------------------------------- */
/* Row shapes                                                                 */
/* -------------------------------------------------------------------------- */

type DivisionRow = {
  id: string;
  code: string;
  label: string;
  sex: string;
  weight_class_max: number | string | null;
  age_category: string;
  order_index: number;
};

type AttemptRow = {
  id: string;
  lift: LiftKey;
  attempt_number: number; // 1-3 in the database, 0-2 in the UI
  weight: number | string | null; // numeric arrives as a string over PostgREST
  result: "good" | "no" | null;
};

type EntryRow = {
  id: string;
  display_name: string;
  bodyweight: number | string | null;
  lot_number: number | null;
  entry_divisions: { division_id: string; is_primary: boolean }[];
  attempts: AttemptRow[];
};

type MeetRow = {
  id: string;
  name: string;
  current_lift: LiftKey;
  current_flight_id: string | null;
  flights: { id: string; name: string; order_index: number }[];
  divisions: DivisionRow[];
  entries: EntryRow[];
};

/**
 * `flights!meet_id` names the column that owns the relationship. Two foreign
 * keys join these tables — flights.meet_id, and meets.current_flight_id
 * pointing back — and PostgREST refuses to guess between them.
 *
 * Comments cannot live inside this string: it is a PostgREST select
 * expression, not SQL.
 */
const SELECT = `
  id, name, current_lift, current_flight_id,
  flights!meet_id ( id, name, order_index ),
  divisions ( id, code, label, sex, weight_class_max, age_category, order_index ),
  entries (
    id, display_name, bodyweight, lot_number,
    entry_divisions ( division_id, is_primary ),
    attempts ( id, lift, attempt_number, weight, result )
  )
`;

/* -------------------------------------------------------------------------- */
/* Mapping                                                                    */
/* -------------------------------------------------------------------------- */

/** Postgres numeric comes back as a string to protect precision. */
const num = (v: number | string | null): number | null => {
  if (v === null) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

/**
 * Nine rows become three arrays of three. Missing rows would be a schema bug
 * rather than a state, but the placeholder keeps a partial read from crashing
 * the grid mid-meet — a blank cell beats a white screen.
 */
function toLifts(rows: AttemptRow[]): Record<LiftKey, Attempt[]> {
  const lifts = Object.fromEntries(
    LIFTS.map((lift) => [
      lift,
      Array.from({ length: 3 }, (): Attempt => ({
        id: "",
        weight: null,
        result: null,
      })),
    ]),
  ) as Record<LiftKey, Attempt[]>;

  for (const row of rows) {
    const slot = row.attempt_number - 1;
    if (slot < 0 || slot > 2 || !lifts[row.lift]) continue;
    lifts[row.lift][slot] = {
      id: row.id,
      weight: num(row.weight),
      result: row.result,
    };
  }

  return lifts;
}

function toLifter(row: EntryRow): Lifter {
  const primary = row.entry_divisions.find((d) => d.is_primary);
  return {
    id: row.id,
    name: row.display_name,
    bw: num(row.bodyweight),
    divisionIds: row.entry_divisions.map((d) => d.division_id),
    primaryDivisionId: primary?.division_id ?? null,
    lifts: toLifts(row.attempts),
  };
}

function toState(row: MeetRow): MeetState {
  const divisions: DivisionRef[] = row.divisions
    .map((d) => ({
      id: d.id,
      code: d.code,
      label: d.label,
      sex: d.sex,
      weightClassMax: num(d.weight_class_max),
      ageCategory: d.age_category,
      orderIndex: d.order_index,
    }))
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const flight =
    row.flights.find((f) => f.id === row.current_flight_id) ??
    [...row.flights].sort((a, b) => a.order_index - b.order_index)[0];

  const lifters = row.entries
    .map(toLifter)
    // Lot order is the meet's own stable order; name keeps it deterministic
    // for anyone not yet assigned a lot.
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    meetId: row.id,
    meetName: row.name,
    flight: flight?.name ?? "—",
    flightId: flight?.id ?? null,
    currentLift: row.current_lift,
    divisions,
    lifters,
    history: [],
    backedUpAt: null,
  };
}

/* -------------------------------------------------------------------------- */
/* Query                                                                      */
/* -------------------------------------------------------------------------- */

export class MeetLoadError extends Error {}

/**
 * The meet currently being run. Anonymous readers can see it because RLS lets
 * anyone read a meet whose status is live or complete — the same path the
 * projection screen will use.
 */
export async function loadLiveMeet(): Promise<MeetState> {
  const { data, error } = await supabaseServer()
    .from("meets")
    .select(SELECT)
    .in("status", ["live", "complete"])
    .order("meet_date", { ascending: false })
    .limit(1)
    .maybeSingle<MeetRow>();

  if (error) {
    throw new MeetLoadError(`Could not read the meet: ${error.message}`);
  }
  if (!data) {
    throw new MeetLoadError(
      "No live meet found. Set a meet's status to 'live' in Supabase.",
    );
  }

  return toState(data);
}
