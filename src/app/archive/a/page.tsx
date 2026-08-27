"use client";

import { useCallback, useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import { useMeet } from "@/archive/hooks/use-meet";
import {
  AttemptGrid,
  type RowVM,
} from "@/archive/components/meet/attempt-grid";
import {
  CellActions,
  type Anchor,
} from "@/archive/components/meet/cell-actions";
import {
  GoodLiftButton,
  MeetFooter,
  MeetHeader,
  NoLiftButton,
} from "@/archive/components/meet/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  type AttemptIndex,
  attemptLabel,
  bestFor,
  formatWeight,
  getUpNext,
  getUpNow,
  isUpNow,
  lastLogged,
  logResult,
  setWeight,
  standingsFor,
  undo,
} from "@/archive/lib/meet";

type Selection = {
  lifterId: string;
  index: AttemptIndex;
  anchor: Anchor;
} | null;

const RailTitle = ({ children }: { children: React.ReactNode }) => (
  <CardTitle className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
    {children}
  </CardTitle>
);

export default function CommandCenterPage() {
  const { state, update, reset } = useMeet("a");
  const [selection, setSelection] = useState<Selection>(null);

  const lift = state.currentLift;
  const upNow = useMemo(() => getUpNow(state), [state]);
  const upNext = useMemo(() => getUpNext(state), [state]);
  const last = lastLogged(state);

  const rows: RowVM[] = useMemo(
    () =>
      state.lifters.map((lifter) => ({
        id: lifter.id,
        name: lifter.name,
        bw: lifter.bw,
        division: lifter.division,
        best: bestFor(lifter, lift),
        hasUpNow: upNow?.lifter.id === lifter.id,
        attempts: lifter.lifts[lift].map((attempt, i) => ({
          index: i as AttemptIndex,
          weight: attempt.weight,
          result: attempt.result,
          upNow: isUpNow(upNow, lifter.id, lift, i),
          selected:
            selection?.lifterId === lifter.id && selection.index === i,
        })),
      })),
    [state, lift, upNow, selection],
  );

  const closeSelection = useCallback(() => setSelection(null), []);

  const handleSelect = useCallback(
    (lifterId: string, index: AttemptIndex, anchor: Anchor) =>
      setSelection((current) =>
        current?.lifterId === lifterId && current.index === index
          ? null
          : { lifterId, index, anchor },
      ),
    [],
  );

  const log = useCallback(
    (lifterId: string, index: AttemptIndex, result: "good" | "no") => {
      update((s) => logResult(s, lifterId, lift, index, result));
      setSelection(null);
    },
    [update, lift],
  );

  const changeWeight = useCallback(
    (lifterId: string, index: AttemptIndex, weight: number | null) => {
      update((s) => setWeight(s, lifterId, lift, index, weight));
      setSelection(null);
    },
    [update, lift],
  );

  const selectedLifter = selection
    ? state.lifters.find((l) => l.id === selection.lifterId)
    : undefined;
  const selectedAttempt =
    selectedLifter && selection
      ? selectedLifter.lifts[lift][selection.index]
      : undefined;

  const standings = upNow ? standingsFor(state, upNow.lifter.division) : [];

  const undoLabel = last
    ? `${state.lifters.find((l) => l.id === last.lifterId)?.name ?? "attempt"} · ${attemptLabel(last.lift, last.attempt)}`
    : null;

  return (
    <div className="flex flex-1 flex-col bg-background">
      <MeetHeader state={state} version="A" />

      <div className="flex flex-1 flex-col gap-4 p-4 xl:flex-row">
        <main className="min-w-0 flex-1">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <AttemptGrid rows={rows} lift={lift} onSelect={handleSelect} />
          </div>
          <p className="mt-2 px-1 text-xs text-muted-foreground">
            Tap any attempt to select it. Pending attempts open weight and result
            controls.
          </p>
        </main>

        <aside className="flex w-full shrink-0 flex-col gap-3 xl:w-[340px]">
          {/* NOW */}
          <Card className="border-platform-border bg-platform-soft/50 gap-3 py-4">
            <CardHeader className="px-4">
              <RailTitle>Now</RailTitle>
            </CardHeader>
            <CardContent className="px-4">
              {upNow ? (
                <>
                  <p className="text-2xl leading-tight font-semibold tracking-tight">
                    {upNow.lifter.name}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {attemptLabel(upNow.lift, upNow.attempt)} ·{" "}
                    {upNow.lifter.division} · {upNow.lifter.bw.toFixed(1)} lb
                  </p>
                  <p className="mt-3 mb-4 text-5xl leading-none font-bold tabular-nums">
                    {upNow.weight}
                    <span className="ml-1.5 text-base font-medium text-muted-foreground">
                      lb
                    </span>
                  </p>
                  <div className="flex gap-2">
                    <GoodLiftButton
                      onClick={() =>
                        log(upNow.lifter.id, upNow.attempt, "good")
                      }
                    />
                    <NoLiftButton
                      onClick={() => log(upNow.lifter.id, upNow.attempt, "no")}
                    />
                  </div>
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
          <Card className="gap-3 py-4">
            <CardHeader className="px-4">
              <RailTitle>
                Standings{upNow ? ` · ${upNow.lifter.division}` : ""}
              </RailTitle>
            </CardHeader>
            <CardContent className="px-4">
              {standings.length ? (
                <ol className="space-y-1.5">
                  {standings.slice(0, 3).map((s) => (
                    <li
                      key={s.lifter.id}
                      className={cn(
                        "flex items-baseline gap-2 rounded-md px-2 py-1.5 text-sm",
                        s.lifter.id === upNow?.lifter.id && "bg-muted",
                      )}
                    >
                      <span className="w-4 shrink-0 text-xs font-semibold text-muted-foreground tabular-nums">
                        {s.rank}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {s.lifter.name}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {s.lifter.bw.toFixed(1)}
                      </span>
                      <span className="w-12 shrink-0 text-right font-semibold tabular-nums">
                        {formatWeight(s.total)}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nothing on the board yet.
                </p>
              )}
            </CardContent>
          </Card>

          {/* UP NEXT */}
          <Card className="gap-3 py-4">
            <CardHeader className="px-4">
              <RailTitle>Up next</RailTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-3 px-4">
              {upNext ? (
                <>
                  <Trophy
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{upNext.lifter.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {attemptLabel(upNext.lift, upNext.attempt)} ·{" "}
                      {upNext.lifter.division}
                    </p>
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
        onReset={reset}
        onUndo={() => update((s) => undo(s))}
        undoLabel={undoLabel}
      />

      {selection && selectedAttempt && selectedAttempt.result === null && (
        <CellActions
          anchor={selection.anchor}
          attempt={selectedAttempt}
          title={selectedLifter?.name ?? ""}
          subtitle={`${attemptLabel(lift, selection.index)} · ${selectedLifter?.division ?? ""}`}
          onLog={(result) => log(selection.lifterId, selection.index, result)}
          onWeight={(weight) =>
            changeWeight(selection.lifterId, selection.index, weight)
          }
          onClose={closeSelection}
        />
      )}
    </div>
  );
}
