import { supabaseServer } from "@/lib/supabase";
import {
  LIFTS,
  type Attempt,
  type DivisionRef,
  type Flight,
  type LiftKey,
  type Lifter,
  type MeetState,
  type Platform,
} from "@/lib/meet";

/**
 * Read the live meet out of Postgres and shape it into the MeetState the grid
 * and the rail already consume. One nested round trip, so the pieces cannot
 * disagree with each other.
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
  weight: number | string | null;
  result: "good" | "no" | null;
  logged_at: string | null;
};

type EntryRow = {
  id: string;
  display_name: string;
  bodyweight: number | string | null;
  lot_number: number | null;
  rack_height_squat: number | null;
  rack_height_bench: number | null;
  flight_id: string;
  entry_divisions: { division_id: string; is_primary: boolean }[];
  attempts: AttemptRow[];
};

type MeetRow = {
  id: string;
  name: string;
  units: "lb" | "kg";
  platforms: {
    id: string;
    name: string;
    number: number;
    current_flight_id: string | null;
    current_lift: LiftKey;
  }[];
  flights: {
    id: string;
    name: string;
    order_index: number;
    platform_id: string;
  }[];
  divisions: DivisionRow[];
  entries: EntryRow[];
};

/**
 * `flights!meet_id` names the column that owns the relationship, because
 * platforms reference flights too and PostgREST refuses to guess. Flights come
 * back flat and are attached to their platform in TypeScript: the composite key
 * on (platform_id, meet_id) is not reachable by a simple embed hint.
 *
 * Comments cannot live inside this string. It is a PostgREST select
 * expression, not SQL.
 */
const SELECT = `
  id, name, units,
  platforms ( id, name, number, current_flight_id, current_lift ),
  flights!meet_id ( id, name, order_index, platform_id ),
  divisions ( id, code, label, sex, weight_class_max, age_category, order_index ),
  entries (
    id, display_name, bodyweight, lot_number, flight_id,
    rack_height_squat, rack_height_bench,
    entry_divisions ( division_id, is_primary ),
    attempts ( id, lift, attempt_number, weight, result, logged_at )
  )
`;

/* -------------------------------------------------------------------------- */
/* Mapping                                                                    */
/* -------------------------------------------------------------------------- */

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
        loggedAt: null,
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
      loggedAt: row.logged_at,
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
    flightId: row.flight_id,
    lot: row.lot_number,
    rackHeight: {
      squat: row.rack_height_squat,
      bench: row.rack_height_bench,
    },
    divisionIds: row.entry_divisions.map((d) => d.division_id),
    primaryDivisionId: primary?.division_id ?? null,
    lifts: toLifts(row.attempts),
  };
}

export type MeetView = {
  platformId?: string;
  flightId?: string;
  lift?: LiftKey;
};

function toState(row: MeetRow, view: MeetView = {}): MeetState {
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

  const flights: Flight[] = row.flights
    .map((f) => ({
      id: f.id,
      name: f.name,
      orderIndex: f.order_index,
      platformId: f.platform_id,
    }))
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const platforms: Platform[] = row.platforms
    .map((p) => ({
      id: p.id,
      name: p.name,
      number: p.number,
      currentFlightId: p.current_flight_id,
      currentLift: p.current_lift,
    }))
    .sort((a, b) => a.number - b.number);

  // A scorekeeper works one platform at a time. Default to the first, which is
  // the only one at Origin and the lowest-numbered anywhere else.
  const platform =
    platforms.find((p) => p.id === view.platformId) ?? platforms[0] ?? null;

  const onPlatform = flights.filter((f) => f.platformId === platform?.id);
  const liveFlightId = platform?.currentFlightId ?? onPlatform[0]?.id ?? null;
  const liveLift = platform?.currentLift ?? "squat";

  // A requested flight is honoured only if it runs on this platform, so a stale
  // or hand-edited URL falls back to what is live rather than showing nothing.
  const flightId =
    onPlatform.find((f) => f.id === view.flightId)?.id ?? liveFlightId;

  const lift = view.lift && LIFTS.includes(view.lift) ? view.lift : liveLift;

  const lifters = row.entries
    .map(toLifter)
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    meetId: row.id,
    meetName: row.name,
    units: row.units,
    platforms,
    flights,
    platformId: platform?.id ?? null,
    flightId,
    currentLift: lift,
    liveFlightId,
    liveLift,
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
 * projection screen uses.
 */
export async function loadLiveMeet(view: MeetView = {}): Promise<MeetState> {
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

  return toState(data, view);
}
