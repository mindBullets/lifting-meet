"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Radio } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabaseBrowser } from "@/lib/supabase";
import {
  type LiftKey,
  type MeetState,
  LIFTS,
  LIFT_LABEL,
  flightsOnPlatform,
  isViewingLive,
} from "@/lib/meet";

/** Marks what is on the platform, so browsing never hides where the meet is. */
function Pill({
  active,
  live,
  onClick,
  title,
  children,
}: {
  active: boolean;
  live?: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
        active
          ? "border-foreground bg-foreground font-medium text-background"
          : "border-border text-foreground hover:border-foreground/40 hover:bg-muted",
      )}
    >
      {children}
      {live && (
        <Radio
          className={cn("size-3", active ? "text-background" : "text-good")}
          aria-label="on the platform"
        />
      )}
    </button>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
      {children}
    </span>
  );
}

/**
 * Two different things wear the same clothes here, so they are kept apart.
 *
 * Picking a flight or a lift changes *what you are looking at*. That is a view,
 * it lives in the URL, and anybody may do it — a spectator reading ahead to the
 * next flight changes nothing for anyone else.
 *
 * What is actually on the platform is meet state in the database, because the
 * projection screen and a second laptop have to agree about it. Only staff move
 * that, and only deliberately, through "Make live".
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
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const flights = flightsOnPlatform(state);
  const viewingLive = isViewingLive(state);

  const go = (next: Partial<Record<"platform" | "flight" | "lift", string>>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) q.set(k, v);
    // A bare "?a=b" does not navigate here — the push needs the path with it.
    router.push(`${pathname}?${q.toString()}`);
  };

  /** Promote what you are viewing to what is running. Staff only. */
  async function makeLive() {
    if (!state.platformId) return;
    setBusy(true);
    setError(null);
    const { error: rpcError } = await supabaseBrowser().rpc(
      "set_platform_focus",
      {
        p_platform_id: state.platformId,
        p_flight_id: state.flightId ?? undefined,
        p_lift: state.currentLift,
      },
    );
    setBusy(false);
    if (rpcError) setError(rpcError.message);
    else onChanged();
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {/* Origin has one platform today, but hiding the control hides the
          concept. A single pill reads as "this is where you are". */}
      <div className="flex items-center gap-1.5">
        <Label>Platform</Label>
        {state.platforms.map((p) => (
          <Pill
            key={p.id}
            active={p.id === state.platformId}
            onClick={() => go({ platform: p.id })}
            title={p.name}
          >
            {p.number}
          </Pill>
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <Label>Flight</Label>
        {flights.length === 0 && (
          <span className="text-xs text-muted-foreground">none</span>
        )}
        {flights.map((f) => (
          <Pill
            key={f.id}
            active={f.id === state.flightId}
            live={f.id === state.liveFlightId}
            onClick={() => go({ flight: f.id })}
          >
            {f.name}
          </Pill>
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <Label>Lift</Label>
        {LIFTS.map((lift: LiftKey) => (
          <Pill
            key={lift}
            active={lift === state.currentLift}
            live={lift === state.liveLift}
            onClick={() => go({ lift })}
          >
            {LIFT_LABEL[lift]}
          </Pill>
        ))}
      </div>

      {!viewingLive && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            Not what is on the platform
          </span>
          {canScore && (
            <button
              type="button"
              onClick={() => void makeLive()}
              disabled={busy}
              className="rounded-full border border-good-border bg-good-soft px-2.5 py-1 text-xs font-medium text-good hover:opacity-80 disabled:opacity-50"
            >
              {busy ? "Setting…" : "Make live"}
            </button>
          )}
        </div>
      )}

      {error && (
        <span className="text-xs text-no" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
