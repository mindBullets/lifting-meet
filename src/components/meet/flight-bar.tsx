"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { supabaseBrowser } from "@/lib/supabase";
import {
  type LiftKey,
  type MeetState,
  LIFTS,
  LIFT_LABEL,
  flightsOnPlatform,
} from "@/lib/meet";

/**
 * What this platform is running: which flight, and which lift.
 *
 * Changing either is a write, not a local view setting. Only one flight is on
 * the bar at a time, so the scorekeeper moving on is the meet moving on — the
 * projection screen and any second laptop have to follow, and they only can if
 * it lives in the database.
 */
export function FlightBar({
  state,
  canScore,
  onChanged,
}: {
  state: MeetState;
  canScore: boolean;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const flights = flightsOnPlatform(state);
  const platform = state.platforms.find((p) => p.id === state.platformId);

  async function focus(next: { flightId?: string; lift?: LiftKey }) {
    if (!state.platformId) return;
    setBusy(true);
    setError(null);
    const { error: rpcError } = await supabaseBrowser().rpc(
      "set_platform_focus",
      {
        p_platform_id: state.platformId,
        p_flight_id: next.flightId,
        p_lift: next.lift,
      },
    );
    setBusy(false);
    if (rpcError) setError(rpcError.message);
    else onChanged();
  }

  const Pill = ({
    active,
    disabled,
    onClick,
    children,
  }: {
    active: boolean;
    disabled?: boolean;
    onClick?: () => void;
    children: React.ReactNode;
  }) =>
    onClick ? (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={active}
        className={cn(
          "rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50",
          active
            ? "border-foreground/30 bg-muted font-medium text-foreground"
            : "border-border text-muted-foreground hover:bg-muted/60",
        )}
      >
        {children}
      </button>
    ) : (
      <span
        className={cn(
          "rounded-full border px-2.5 py-1 text-xs",
          active
            ? "border-foreground/30 bg-muted font-medium"
            : "border-border text-muted-foreground",
        )}
      >
        {children}
      </span>
    );

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {/* Origin runs one platform, so naming it would be noise. It appears the
          moment a meet has two. */}
      {state.platforms.length > 1 && (
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
            Platform
          </span>
          {state.platforms.map((p) => (
            <Pill
              key={p.id}
              active={p.id === state.platformId}
              onClick={
                p.id === state.platformId
                  ? undefined
                  : () => {
                      // Switching platform is a local move between two boards,
                      // not a change to the meet, so it stays in the URL.
                      const url = new URL(window.location.href);
                      url.searchParams.set("platform", p.id);
                      window.location.href = url.toString();
                    }
              }
            >
              {p.number}
            </Pill>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <span className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
          Flight
        </span>
        {flights.length === 0 && (
          <span className="text-xs text-muted-foreground">none</span>
        )}
        {flights.map((f) => (
          <Pill
            key={f.id}
            active={f.id === state.flightId}
            disabled={busy}
            onClick={
              canScore && f.id !== state.flightId
                ? () => void focus({ flightId: f.id })
                : undefined
            }
          >
            {f.name}
          </Pill>
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <span className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
          Lift
        </span>
        {LIFTS.map((lift) => (
          <Pill
            key={lift}
            active={lift === state.currentLift}
            disabled={busy}
            onClick={
              canScore && lift !== state.currentLift
                ? () => void focus({ lift })
                : undefined
            }
          >
            {LIFT_LABEL[lift]}
          </Pill>
        ))}
      </div>

      {platform && state.platforms.length > 1 && (
        <span className="text-xs text-muted-foreground">{platform.name}</span>
      )}

      {error && (
        <span className="text-xs text-no" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
