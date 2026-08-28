"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useCallback } from "react";
import { cn } from "@/lib/utils";
import { type ConnectionState, subscribeToMeet } from "@/lib/realtime";
import { ensureMeetStore, getMeetSnapshot, subscribeMeet } from "@/lib/meet-store";
import {
  type MeetState,
  LIFT_LABEL,
  currentFlight,
  divisionLabel,
  formatWeight,
  getUpNext,
  getUpNow,
  primaryDivision,
  standingsFor,
} from "@/lib/meet";

/**
 * The spectator view, sized for the back of the gym.
 *
 * Read-only, so it takes every server row without consulting the outbox: it has
 * no local edits to protect. Nothing here is interactive, and nothing here can
 * write — it runs on the anon key, which RLS allows to read a live meet and
 * change nothing.
 */
export function Projection({ initialState }: { initialState: MeetState }) {
  ensureMeetStore(initialState);

  const state = useSyncExternalStore(
    subscribeMeet,
    getMeetSnapshot,
    useCallback(() => initialState, [initialState]),
  );

  const [connection, setConnection] = useState<ConnectionState>("connecting");
  useEffect(
    () => subscribeToMeet(initialState.meetId, setConnection, true),
    [initialState.meetId],
  );

  const upNow = useMemo(() => getUpNow(state), [state]);
  const upNext = useMemo(() => getUpNext(state), [state]);

  const divisionId = upNow?.lifter.primaryDivisionId ?? null;
  const division = upNow ? primaryDivision(state, upNow.lifter) : null;
  const standings = divisionId ? standingsFor(state, divisionId) : [];

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-background px-[3vw] py-[2.5vh]">
      <header className="flex items-baseline justify-between gap-6">
        <h1 className="text-[2.2vw] font-semibold tracking-tight">
          {state.meetName}
        </h1>
        <p className="text-[1.6vw] text-muted-foreground">
          {currentFlight(state)?.name ?? "—"} · {LIFT_LABEL[state.currentLift]}
        </p>
        {/* Spectators do not need a connection indicator, but staff glancing at
            the projector do — a frozen board and a quiet room look identical. */}
        <span
          className={cn(
            "size-[0.9vw] shrink-0 rounded-full",
            connection === "live"
              ? "bg-good"
              : connection === "connecting"
                ? "bg-platform"
                : "bg-no",
          )}
          title={`Realtime ${connection}`}
          aria-label={`Realtime ${connection}`}
        />
      </header>

      <div className="mt-[3vh] grid flex-1 gap-[2vw] lg:grid-cols-[3fr_2fr]">
        {/* ── On the platform ─────────────────────────────────────────── */}
        <section className="flex flex-col justify-center rounded-[1vw] border-2 border-platform-border bg-platform-soft/50 px-[2.5vw] py-[3vh]">
          {upNow ? (
            <>
              <p className="text-[1.4vw] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
                Now lifting
              </p>
              <p className="mt-[1vh] text-[5.2vw] leading-none font-bold tracking-tight">
                {upNow.lifter.name}
              </p>
              <p className="mt-[1.5vh] text-[2vw] text-muted-foreground">
                {divisionLabel(state, upNow.lifter)}
                {division ? ` · ${division.label}` : ""} ·{" "}
                {LIFT_LABEL[upNow.lift]} attempt {upNow.attempt + 1}
              </p>
              <p className="mt-[2vh] text-[9vw] leading-none font-bold tabular-nums">
                {upNow.weight}
                <span className="ml-[1vw] text-[3vw] font-medium text-muted-foreground">
                  lb
                </span>
              </p>
            </>
          ) : (
            <p className="text-[3vw] text-muted-foreground">
              Waiting for the next attempt
            </p>
          )}
        </section>

        {/* ── Standings and up next ───────────────────────────────────── */}
        <aside className="flex flex-col gap-[2vh]">
          <section className="flex-1 rounded-[1vw] border border-border bg-card px-[1.8vw] py-[2vh]">
            <p className="text-[1.1vw] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
              {division ? division.label : "Standings"}
            </p>
            <ol className="mt-[1.5vh] space-y-[1vh]">
              {standings.slice(0, 5).map((s) => (
                <li
                  key={s.lifter.id}
                  className={cn(
                    "flex items-baseline gap-[1vw] rounded-[0.6vw] px-[0.8vw] py-[0.8vh] text-[1.9vw]",
                    s.lifter.id === upNow?.lifter.id && "bg-muted font-semibold",
                  )}
                >
                  <span className="w-[2vw] shrink-0 text-muted-foreground tabular-nums">
                    {s.rank}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{s.lifter.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatWeight(s.total)}
                  </span>
                </li>
              ))}
              {standings.length === 0 && (
                <li className="text-[1.6vw] text-muted-foreground">
                  Nothing on the board yet
                </li>
              )}
            </ol>
          </section>

          <section className="rounded-[1vw] border border-border bg-card px-[1.8vw] py-[2vh]">
            <p className="text-[1.1vw] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
              Up next
            </p>
            {upNext ? (
              <div className="mt-[1vh] flex items-baseline justify-between gap-[1vw]">
                <span className="min-w-0 flex-1 truncate text-[2.4vw] font-semibold">
                  {upNext.lifter.name}
                </span>
                <span className="shrink-0 text-[2.4vw] font-bold tabular-nums">
                  {upNext.weight}
                </span>
              </div>
            ) : (
              <p className="mt-[1vh] text-[1.6vw] text-muted-foreground">
                Nothing queued
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
