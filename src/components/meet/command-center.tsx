"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useMeet } from "@/hooks/use-meet";
import { AttemptGrid, type RowVM } from "@/components/meet/attempt-grid";
import { CellActions, type Anchor } from "@/components/meet/cell-actions";
import { StaffBar } from "@/components/meet/staff-bar";
import {
  EMPTY_FILTER,
  GridFilters,
  type GridFilter,
  isFiltering,
} from "@/components/meet/grid-filters";
import {
  CategoryBadge,
  DivisionBadges,
} from "@/components/meet/division-badges";
import { FlightBar } from "@/components/meet/flight-bar";
import { useMeetRole } from "@/hooks/use-meet-role";
import {
  GoodLiftButton,
  MeetFooter,
  MeetHeader,
  NoLiftButton,
} from "@/components/meet/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  type AttemptIndex,
  type MeetState,
  type Standing,
  attemptLabel,
  bestFor,
  categoryLabel,
  currentFlight,
  currentRound,
  divisionLabel,
  roundOrder,
  divisionsOf,
  mostSpecificDivision,
  formatBw,
  formatWeight,
  formatWilks,
  getUpNext,
  getUpNow,
  isUpNow,
  lastLogged,
  standingsFor,
  totalFor,
  wilksFor,
} from "@/lib/meet";

type Selection = {
  lifterId: string;
  index: AttemptIndex;
  anchor: Anchor;
} | null;

function StandingRow({
  standing: s,
  highlight,
}: {
  standing: Standing;
  highlight?: boolean;
}) {
  return (
    <li
      className={cn(
        "flex items-baseline gap-2 rounded-md px-2 py-1.5 text-sm",
        highlight && "bg-muted font-medium",
      )}
    >
      <span className="w-4 shrink-0 text-xs font-semibold text-muted-foreground tabular-nums">
        {s.rank}
      </span>
      <span className="min-w-0 flex-1 truncate">{s.lifter.name}</span>
      <span
        className="w-14 shrink-0 text-right text-xs text-muted-foreground tabular-nums"
        title={`Bodyweight ${formatBw(s.lifter.bw)} lb`}
      >
        {formatWilks(s.wilks)}
      </span>
      <span className="w-12 shrink-0 text-right font-semibold tabular-nums">
        {formatWeight(s.total)}
      </span>
    </li>
  );
}

const RailTitle = ({ children }: { children: React.ReactNode }) => (
  <CardTitle className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
    {children}
  </CardTitle>
);

export function CommandCenter({ initialState }: { initialState: MeetState }) {
  const { state, outbox, log, changeWeight, clearAttempt, undoLast, reload } =
    useMeet(initialState);

  // Held here rather than inside StaffBar so the meet is asked once, and so the
  // controls and the badge can never disagree about who is signed in.
  const meetRole = useMeetRole(initialState.meetId);
  // While the session is still loading, assume no. A brief disabled button
  // costs a moment; an enabled one costs a lift that never saves.
  const canScore = meetRole.role === "staff";
  const [selection, setSelection] = useState<Selection>(null);
  // Which of the up-now lifter's divisions the rail is showing. Held loosely:
  // when the platform moves to someone else the override stops matching and the
  // rail falls back to their primary on its own.
  const [divisionOverride, setDivisionOverride] = useState<string | null>(null);
  const [filter, setFilter] = useState<GridFilter>(EMPTY_FILTER);

  const lift = state.currentLift;
  const round = useMemo(() => currentRound(state), [state]);
  const upNow = useMemo(() => getUpNow(state), [state]);
  const upNext = useMemo(() => getUpNext(state), [state]);
  const last = lastLogged(state);

  const ordered = useMemo(() => roundOrder(state), [state]);

  /**
   * Applied to the rows alone. Up-now, up-next and the standings all derive
   * from the meet, so a hidden lifter still lifts when their turn comes.
   */
  const visible = useMemo(() => {
    const q = filter.query.trim().toLowerCase();
    return ordered.filter((lifter) => {
      if (q) {
        const haystack = [
          lifter.name,
          ...divisionsOf(state, lifter).map((d) => `${categoryLabel(d)} ${d.label}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (filter.result === "all") return true;

      const attempts = lifter.lifts[lift];
      if (filter.result === "pending") {
        return attempts.some((a) => a.weight !== null && a.result === null);
      }
      return attempts.some((a) => a.result === filter.result);
    });
  }, [ordered, state, lift, filter]);

  const rows: RowVM[] = useMemo(
    () =>
      visible.map((lifter) => ({
        id: lifter.id,
        name: lifter.name,
        bw: lifter.bw,
        division: divisionLabel(state, lifter),
        divisionBadges: <DivisionBadges state={state} lifter={lifter} />,
        best: bestFor(lifter, lift),
        total: totalFor(lifter),
        wilks: wilksFor(state, lifter),
        hasUpNow: upNow?.lifter.id === lifter.id,
        attempts: lifter.lifts[lift].map((attempt, i) => ({
          index: i as AttemptIndex,
          weight: attempt.weight,
          result: attempt.result,
          upNow: isUpNow(upNow, lifter.id, lift, i),
          selected: selection?.lifterId === lifter.id && selection.index === i,
        })),
      })),
    [visible, state, lift, upNow, selection],
  );

  const closeSelection = useCallback(() => setSelection(null), []);

  const handleSelect = useCallback(
    (lifterId: string, index: AttemptIndex, anchor: Anchor) =>
      !canScore
        ? undefined
        :
      setSelection((currentSel) =>
        currentSel?.lifterId === lifterId && currentSel.index === index
          ? null
          : { lifterId, index, anchor },
      ),
    [canScore],
  );

  const logAt = useCallback(
    (lifterId: string, index: AttemptIndex, result: "good" | "no") => {
      log(lifterId, lift, index, result);
      setSelection(null);
    },
    [log, lift],
  );

  const weightAt = useCallback(
    (lifterId: string, index: AttemptIndex, weight: number | null) => {
      changeWeight(lifterId, lift, index, weight);
      setSelection(null);
    },
    [changeWeight, lift],
  );

  const selectedLifter = selection
    ? state.lifters.find((l) => l.id === selection.lifterId)
    : undefined;
  const selectedAttempt =
    selectedLifter && selection
      ? selectedLifter.lifts[lift][selection.index]
      : undefined;

  // Every division the lifter on the platform places in, and the one on show.
  const upNowDivisions = upNow ? divisionsOf(state, upNow.lifter) : [];
  const activeDivisionId =
    divisionOverride && upNowDivisions.some((d) => d.id === divisionOverride)
      ? divisionOverride
      : ((upNow ? mostSpecificDivision(state, upNow.lifter)?.id : null) ?? null);
  const standings = activeDivisionId
    ? standingsFor(state, activeDivisionId)
    : [];

  // Null when they are already in the three shown, or not in this division.
  const outsideTop3 =
    standings.slice(3).find((s) => s.lifter.id === upNow?.lifter.id) ?? null;

  const undoLabel = last
    ? `${state.lifters.find((l) => l.id === last.lifterId)?.name ?? "attempt"} · ${attemptLabel(last.lift, last.attempt)}`
    : null;

  return (
    <div className="flex flex-1 flex-col bg-background">
      <MeetHeader
        state={state}
        outbox={outbox}
        right={<StaffBar {...meetRole} />}
      />

      <div className="border-b border-border bg-card px-5 py-2">
        <FlightBar state={state} canScore={canScore} onChanged={reload} />
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4 xl:flex-row">
        <main className="min-w-0 flex-1 xl:flex-[3]">
          {!canScore && !meetRole.loading && (
            <p className="mb-3 text-xs text-muted-foreground">
              {meetRole.role === "anonymous" ? (
                <>
                  Viewing only.{" "}
                  <Link href="/sign-in" className="underline">
                    Sign in
                  </Link>{" "}
                  to score.
                </>
              ) : (
                "Viewing only. Your account is not staff on this meet."
              )}
            </p>
          )}
          {/* A view control, not a write. Staff are who will use it, but a
              spectator looking for one name costs nothing and it is one less
              path that only exists when signed in. */}
          <GridFilters
            filter={filter}
            onChange={setFilter}
            shown={visible.length}
            total={ordered.length}
          />

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {rows.length ? (
              <AttemptGrid rows={rows} lift={lift} onSelect={handleSelect} />
            ) : (
              <p className="px-5 py-8 text-sm text-muted-foreground">
                {isFiltering(filter)
                  ? "No athlete in this flight matches the filter."
                  : currentFlight(state)
                    ? "Nobody is in this flight yet."
                    : "This platform has no flight selected."}
              </p>
            )}
          </div>
          {canScore && (
            <p className="mt-2 px-1 text-xs text-muted-foreground">
              Tap any attempt to select it. Pending attempts open weight and
              result controls.
            </p>
          )}
        </main>

        {/* The rail always reads now, up next, standings: what is on the bar,
            what follows it, then the board. On a phone it sits above the grid,
            which is reference; side by side the grid leads. */}
        <aside className="order-first flex w-full shrink-0 flex-col gap-3 xl:order-none xl:w-auto xl:flex-[2]">
          {/* NOW */}
          <Card className="order-1 border-platform-border bg-platform-soft/50 gap-3 py-4">
            <CardHeader className="px-4">
              <RailTitle>
                Now{round !== null ? ` · Round ${round + 1}` : ""}
              </RailTitle>
            </CardHeader>
            <CardContent className="px-4">
              {upNow ? (
                <>
                  <DivisionBadges
                    state={state}
                    lifter={upNow.lifter}
                    className="mb-1.5"
                  />
                  <p className="text-2xl leading-tight font-semibold tracking-tight">
                    {upNow.lifter.name}
                  </p>
                  <p className="mt-3 mb-4 text-5xl leading-none font-bold tabular-nums">
                    {upNow.weight}
                    <span className="ml-1.5 text-base font-medium text-muted-foreground">
                      lb
                    </span>
                  </p>
                  {canScore && (
                    <div className="flex gap-2">
                      <GoodLiftButton
                        onClick={() =>
                          logAt(upNow.lifter.id, upNow.attempt, "good")
                        }
                      />
                      <NoLiftButton
                        onClick={() =>
                          logAt(upNow.lifter.id, upNow.attempt, "no")
                        }
                      />
                    </div>
                  )}
                </>
              ) : (
                <p className="py-4 text-sm text-muted-foreground">
                  No attempt has a declared weight. Set one in the grid to put a
                  lifter on the platform.
                </p>
              )}
            </CardContent>
          </Card>

          {/* STANDINGS */}
          <Card className="order-3 gap-3 py-4">
            <CardHeader className="px-4">
              {/* Class and categories on one line: a lifter places in Open and,
                  when one applies, an age band, and the same total can rank
                  differently in each. Keeping them together makes it read as
                  one row of choices rather than a title and a toolbar. */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <RailTitle>Standings</RailTitle>
                {upNowDivisions.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDivisionOverride(d.id)}
                    aria-pressed={d.id === activeDivisionId}
                    className="focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <CategoryBadge
                      label={categoryLabel(d)}
                      active={d.id === activeDivisionId}
                    />
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="px-4">

              {standings.length ? (
                <>
                  {/* Two bare numbers to a row is a guess without these. */}
                  <div className="flex items-baseline gap-2 px-2 pb-1 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
                    <span className="w-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">Athlete</span>
                    <span className="w-14 shrink-0 text-right">Wilks</span>
                    <span className="w-12 shrink-0 text-right">Total</span>
                  </div>
                  <ol className="space-y-1.5">
                    {standings.slice(0, 3).map((s) => (
                      <StandingRow
                        key={s.lifter.id}
                        standing={s}
                        highlight={s.lifter.id === upNow?.lifter.id}
                      />
                    ))}
                  </ol>

                  {/* The lifter on the platform, when the top three does not
                      already contain them. Where they stand is the reason
                      anyone glances at this card mid-attempt, and it should
                      not require scrolling a division to find. */}
                  {outsideTop3 && (
                    <ol className="mt-1.5 space-y-1.5 border-t border-border pt-1.5">
                      <StandingRow standing={outsideTop3} highlight />
                    </ol>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nothing on the board yet.
                </p>
              )}
            </CardContent>
          </Card>

          {/* UP NEXT */}
          <Card className="order-2 gap-3 py-4">
            <CardHeader className="px-4">
              <RailTitle>Up next</RailTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-3 px-4">
              {upNext ? (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{upNext.lifter.name}</p>
                  </div>
                  <p className="text-xl font-semibold tabular-nums">
                    {upNext.weight}
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nothing queued behind the platform.
                </p>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      <MeetFooter
        onReset={reload}
        onUndo={undoLast}
        canScore={canScore}
        undoLabel={undoLabel}
      />

      {selection && selectedAttempt && (
        <CellActions
          anchor={selection.anchor}
          attempt={selectedAttempt}
          title={selectedLifter?.name ?? ""}
          subtitle={`${attemptLabel(lift, selection.index)} · ${
            selectedLifter ? divisionLabel(state, selectedLifter) : ""
          }`}
          onLog={(result) => logAt(selection.lifterId, selection.index, result)}
          onWeight={(weight) =>
            weightAt(selection.lifterId, selection.index, weight)
          }
          onClear={() => {
            clearAttempt(selection.lifterId, lift, selection.index);
            setSelection(null);
          }}
          onClose={closeSelection}
          canScore={canScore}
        />
      )}
    </div>
  );
}
